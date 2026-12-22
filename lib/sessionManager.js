
const fs = require("fs");
const path = require("path");
const EventEmitter = require("events");

const {
  default: makeWASocket,
  useMultiFileAuthState,
  fetchLatestBaileysVersion,
  DisconnectReason,
  Browsers
} = require("@whiskeysockets/baileys");

function sanitizeSessionId(input = "") {
  return String(input).replace(/[^a-zA-Z0-9_-]/g, "").slice(0, 64);
}

function normalizePhone(input = "") {
  return String(input).replace(/\D/g, "");
}

function maskSessionId(sessionId = "") {
  const s = sanitizeSessionId(sessionId);
  if (s.length <= 6) return "***";
  return `${s.slice(0, 3)}***${s.slice(-3)}`;
}

function extractDisconnectMeta(err) {
  const statusCode =
    err?.output?.statusCode ??
    err?.data?.statusCode ??
    err?.statusCode ??
    null;

  return {
    statusCode,
    message: err?.message || "Connection Closed",
    name: err?.name || "Error"
  };
}

class SessionManager extends EventEmitter {
  constructor(options = {}) {
    super();

    this.sessionsDir = path.resolve(options.sessionsDir || "./session");
    this.dataDir = path.resolve(options.dataDir || "./database");
    this.tempDir = path.resolve(options.tempDir || "./temp");

    this.maxSessions = Number(options.maxSessions || 1000);
    this.pairingTtlMs =
      Number(options.pairingCodeTtlSeconds || 300) * 1000;

    this.sockets = new Map();
    this.states = new Map();
    this.locks = new Map();
    this.reconnectTimers = new Map();
    this.reconnectAttempts = new Map();
    this.pendingExpiresAt = new Map();
    this.pairingInFlight = new Set();
    this.pairingGraceUntil = new Map();
    this.loggedOutSet = new Set();
    this.handlersMap = new Map();

    fs.mkdirSync(this.sessionsDir, { recursive: true });
    fs.mkdirSync(this.dataDir, { recursive: true });
    fs.mkdirSync(this.tempDir, { recursive: true });
  }

  getSessionDir(sessionId) {
    const safe = sanitizeSessionId(sessionId);
    if (!safe) throw new Error("Invalid session ID");
    return path.join(this.sessionsDir, safe);
  }

  hasSavedCreds(sessionId) {
    try {
      return fs.existsSync(
        path.join(this.getSessionDir(sessionId), "creds.json")
      );
    } catch {
      return false;
    }
  }

  async withLock(sessionId, fn) {
    const key = sanitizeSessionId(sessionId);
    const prev = this.locks.get(key) || Promise.resolve();

    let release;
    const next = new Promise(resolve => {
      release = resolve;
    });

    const chain = prev.then(() => next);
    this.locks.set(key, chain);

    await prev;

    try {
      return await fn();
    } finally {
      release();
      if (this.locks.get(key) === chain) {
        this.locks.delete(key);
      }
    }
  }

  clearReconnectTimer(sessionId) {
    const key = sanitizeSessionId(sessionId);
    const timer = this.reconnectTimers.get(key);

    if (timer) {
      clearTimeout(timer);
      this.reconnectTimers.delete(key);
    }
  }

  setState(sessionId, state, extra = {}) {
    const key = sanitizeSessionId(sessionId);
    const previous = this.states.get(key) || {};

    this.states.set(key, {
      ...previous,
      state,
      updatedAt: Date.now(),
      ...extra
    });
  }

  getStatus(sessionId) {
    const key = sanitizeSessionId(sessionId);
    const info = this.states.get(key);
    const hasCreds = this.hasSavedCreds(key);

    return {
      exists: Boolean(info || hasCreds),
      state: info?.state || (hasCreds ? "disconnected" : "expired"),
      hasCreds,
      lastStatusCode: info?.lastStatusCode ?? null,
      lastError: info?.lastError ?? null,
      updatedAt: info?.updatedAt ?? null
    };
  }

  cleanupExpiredPending(now = Date.now()) {
    for (const [sessionId, expiresAt] of this.pendingExpiresAt.entries()) {
      if (
        expiresAt <= now &&
        !this.hasSavedCreds(sessionId) &&
        !this.pairingInFlight.has(sessionId)
      ) {
        this.pendingExpiresAt.delete(sessionId);
        this.closeSession(sessionId, false).catch(() => {});
      }
    }
  }

  waitForHandshake(sock, timeoutMs = 15000) {
    if (!sock) {
      return Promise.reject(new Error("Socket not initialized"));
    }

    if (sock?.ws?.readyState === 1) {
      return Promise.resolve();
    }

    return new Promise((resolve, reject) => {
      let settled = false;

      const cleanup = () => {
        clearTimeout(timer);
        try {
          sock?.ev?.off?.("connection.update", onUpdate);
        } catch {}
      };

      const done = error => {
        if (settled) return;
        settled = true;
        cleanup();

        if (error) reject(error);
        else resolve();
      };

      const onUpdate = update => {
        if (
          sock?.ws?.readyState === 1 ||
          update?.connection === "open" ||
          update?.qr
        ) {
          done();
        } else if (update?.connection === "close") {
          const meta = extractDisconnectMeta(
            update?.lastDisconnect?.error
          );
          done(new Error(meta.message));
        }
      };

      const timer = setTimeout(() => {
        if (sock?.ws?.readyState === 1) {
          done();
        } else {
          done(new Error("Connection handshake timed out."));
        }
      }, timeoutMs);

      timer.unref?.();
      sock.ev.on("connection.update", onUpdate);
    });
  }

  async createSocket(sessionId, handlers = {}, options = {}) {
    const safeId = sanitizeSessionId(sessionId);
    if (!safeId) throw new Error("Invalid session ID");

    return this.withLock(safeId, async () => {
      this.cleanupExpiredPending();
      this.loggedOutSet.delete(safeId);
      this.clearReconnectTimer(safeId);

      const existingSock = this.sockets.get(safeId);
      const currentState = this.states.get(safeId)?.state;

      if (
        existingSock &&
        !options.force &&
        ["connected", "connecting", "pairing"].includes(currentState)
      ) {
        this.handlersMap.set(safeId, handlers);
        return existingSock;
      }

      if (existingSock) {
        try {
          existingSock.ev.removeAllListeners();
          existingSock.ws?.close?.();
          existingSock.end?.();
        } catch {}

        this.sockets.delete(safeId);
      }

      if (
        this.sockets.size >= this.maxSessions &&
        !this.hasSavedCreds(safeId)
      ) {
        throw new Error("Maximum session capacity reached");
      }

      this.handlersMap.set(safeId, handlers);
      this.setState(safeId, "starting", {
        lastStatusCode: null,
        lastError: null
      });

      const sessionDir = this.getSessionDir(safeId);
      fs.mkdirSync(sessionDir, { recursive: true });

      const { state, saveCreds } =
        await useMultiFileAuthState(sessionDir);

      let version;

      try {
        const fetched = await fetchLatestBaileysVersion();
        version = fetched.version;

        console.log(
          `[WA] session=${maskSessionId(safeId)} version=${version.join(".")}`
        );
      } catch (error) {
        console.warn(
          `[WA] version fallback: ${error?.message || "default"}`
        );
      }

      this.setState(safeId, "connecting");

      const sock = makeWASocket({
        ...(version ? { version } : {}),
        auth: state,
        printQRInTerminal: false,
        browser: Browsers.ubuntu("Chrome"),
        connectTimeoutMs: 60000,
        defaultQueryTimeoutMs: 60000,
        syncFullHistory: false,
        markOnlineOnConnect: false
      });

      this.sockets.set(safeId, sock);
      sock.ev.on("creds.update", saveCreds);

      sock.ev.on("messages.upsert", async payload => {
        const handler = this.handlersMap.get(safeId) || handlers;

        if (typeof handler?.onMessages === "function") {
          try {
            await handler.onMessages(safeId, sock, payload);
          } catch (error) {
            console.error("[WA] message handler error:", error?.message);
          }
        }
      });

      sock.ev.on("connection.update", async update => {
        const { connection, lastDisconnect, qr } = update || {};
        const handler = this.handlersMap.get(safeId) || handlers;

        if (qr && !this.pairingInFlight.has(safeId)) {
          console.log(
            `[WA] session=${maskSessionId(safeId)} qr_issued=true`
          );
        }

        if (connection === "open") {
          this.reconnectAttempts.delete(safeId);
          this.pendingExpiresAt.delete(safeId);
          this.pairingGraceUntil.delete(safeId);

          this.setState(safeId, "connected", {
            lastStatusCode: 200,
            lastError: null
          });

          console.log(
            `[WA] session=${maskSessionId(safeId)} state=open`
          );

          if (typeof handler?.onConnected === "function") {
            try {
              await handler.onConnected(safeId, sock);
            } catch (error) {
              console.error("[WA] connected handler error:", error?.message);
            }
          }

          return;
        }

        if (connection !== "close") return;

        const meta = extractDisconnectMeta(lastDisconnect?.error);
        const isPairing = this.pairingInFlight.has(safeId);
        const inGrace =
          (this.pairingGraceUntil.get(safeId) || 0) > Date.now();

        const isRegistered = Boolean(state?.creds?.registered);

        console.warn(
          `[WA] session=${maskSessionId(safeId)} state=close status=${meta.statusCode ?? "unknown"} error=${meta.name}:${meta.message} pairingInFlight=${isPairing} registered=${isRegistered}`
        );

        this.sockets.delete(safeId);

        const explicitLogout =
          isRegistered &&
          (
            meta.statusCode === DisconnectReason.loggedOut ||
            this.loggedOutSet.has(safeId)
          );

        if (!isPairing && !inGrace && explicitLogout) {
          this.setState(safeId, "logged_out", {
            lastStatusCode: meta.statusCode,
            lastError: meta.message
          });

          await this.closeSession(safeId, true);

          if (typeof handler?.onLoggedOut === "function") {
            await handler.onLoggedOut(safeId);
          }

          return;
        }

        this.setState(safeId, "disconnected", {
          lastStatusCode: meta.statusCode,
          lastError: meta.message
        });

        this.emit("socket.close", {
          sessionId: safeId,
          statusCode: meta.statusCode,
          reason: meta.message
        });

        if (
          isPairing ||
          inGrace ||
          !isRegistered ||
          !this.hasSavedCreds(safeId)
        ) {
          return;
        }

        const attempt =
          (this.reconnectAttempts.get(safeId) || 0) + 1;

        this.reconnectAttempts.set(safeId, attempt);

        const delayMs = Math.min(
          4000 * Math.pow(2, Math.min(attempt - 1, 4)),
          60000
        );

        this.clearReconnectTimer(safeId);

        const timer = setTimeout(() => {
          if (
            this.loggedOutSet.has(safeId) ||
            this.pairingInFlight.has(safeId)
          ) {
            return;
          }

          this.createSocket(safeId, handler, { force: true }).catch(
            error => {
              console.error(
                `[WA] reconnect failed session=${maskSessionId(safeId)}:`,
                error?.message || error
              );
            }
          );
        }, delayMs);

        timer.unref?.();
        this.reconnectTimers.set(safeId, timer);
      });
    });

    return sock;
  }

  async requestPairingCode(sessionId, phone, handlers = {}) {
    const safeId = sanitizeSessionId(sessionId);
    const cleanPhone = normalizePhone(phone);

    if (!safeId) throw new Error("Invalid session ID");
    if (!/^\d{10,15}$/.test(cleanPhone)) {
      throw new Error("Invalid phone number");
    }

    if (this.pairingInFlight.has(safeId)) {
      throw new Error("A pairing request is already in progress.");
    }

    this.pairingInFlight.add(safeId);
    this.pairingGraceUntil.set(safeId, Date.now() + 60000);
    this.clearReconnectTimer(safeId);

    try {
      const sock = await this.createSocket(safeId, handlers);
      this.setState(safeId, "pairing", { lastError: null });
      this.pendingExpiresAt.set(
        safeId,
        Date.now() + this.pairingTtlMs
      );

      if (typeof sock.requestPairingCode !== "function") {
        throw new Error("Pairing code API unavailable on socket");
      }

      await this.waitForHandshake(sock, 20000);

      const rawCode = await Promise.race([
        sock.requestPairingCode(cleanPhone),
        new Promise((_, reject) =>
          setTimeout(
            () => reject(new Error("Pairing code request timed out.")),
            30000
          )
        )
      ]);

      const pairingCode = String(rawCode || "").trim();

      if (!pairingCode) {
        throw new Error("Empty pairing code returned by WhatsApp");
      }

      console.log(
        `[WA] session=${maskSessionId(safeId)} pairing_code_issued=true`
      );

      return pairingCode;
    } catch (error) {
      const meta = extractDisconnectMeta(error);
      const status = this.getStatus(safeId);

      const detail =
        status.lastError || meta.message || "Connection Closed";

      this.setState(safeId, "failed", {
        lastStatusCode: status.lastStatusCode ?? meta.statusCode ?? null,
        lastError: detail
      });

      console.error(
        `[WA] session=${maskSessionId(safeId)} pairing_failed error=${detail}`
      );

      throw new Error(detail);
    } finally {
      this.pairingInFlight.delete(safeId);
      this.pairingGraceUntil.set(safeId, Date.now() + 60000);
    }
  }

  async restoreSavedSessions(handlers = {}) {
    if (!fs.existsSync(this.sessionsDir)) return [];

    const entries = fs.readdirSync(this.sessionsDir, {
      withFileTypes: true
    });

    const restored = [];

    for (const entry of entries) {
      if (!entry.isDirectory()) continue;

      const sid = sanitizeSessionId(entry.name);
      if (!sid || !this.hasSavedCreds(sid)) continue;

      try {
        await this.createSocket(sid, handlers);
        restored.push(sid);
      } catch (error) {
        this.setState(sid, "failed", {
          lastError: error?.message || "Restore failed"
        });

        console.error(
          `[WA] restore failed session=${maskSessionId(sid)}:`,
          error?.message || error
        );
      }
    }

    return restored;
  }

  async closeSession(sessionId, removeCreds = false) {
    const safeId = sanitizeSessionId(sessionId);
    if (!safeId) return;

    const shouldRemoveCreds = Boolean(removeCreds);

    if (shouldRemoveCreds) {
      this.loggedOutSet.add(safeId);
    }

    this.clearReconnectTimer(safeId);
    this.reconnectAttempts.delete(safeId);

    const sock = this.sockets.get(safeId);

    if (sock) {
      try {
        sock.ev.removeAllListeners();
        sock.ws?.close?.();
        sock.end?.();
      } catch {}

      this.sockets.delete(safeId);
    }

    this.handlersMap.delete(safeId);

    if (shouldRemoveCreds) {
      this.pendingExpiresAt.delete(safeId);
      this.pairingGraceUntil.delete(safeId);

      const dir = this.getSessionDir(safeId);

      if (fs.existsSync(dir)) {
        fs.rmSync(dir, { recursive: true, force: true });
      }

      this.setState(safeId, "logged_out");
    } else {
      this.setState(
        safeId,
        this.hasSavedCreds(safeId) ? "disconnected" : "expired"
      );
    }
  }

  getStats() {
    return {
      activeSessions: this.sockets.size,
      savedSessions: this.states.size,
      pairingInFlight: this.pairingInFlight.size
    };
  }
}

module.exports = {
  SessionManager,
  sanitizeSessionId,
  normalizePhone
};
