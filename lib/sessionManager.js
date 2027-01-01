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

const MAX_CACHED_MESSAGES_PER_SESSION = 500;

function sanitizeSessionId(input = "") {
  return String(input).replace(/[^a-zA-Z0-9_-]/g, "").slice(0, 64);
}

function normalizePhone(input = "") {
  return String(input).replace(/\D/g, "");
}

function maskSessionId(sessionId = "") {
  const s = sanitizeSessionId(sessionId);
  return s.length <= 6 ? "***" : `${s.slice(0, 3)}***${s.slice(-3)}`;
}

function extractDisconnectMeta(err) {
  return {
    statusCode:
      err?.output?.statusCode ??
      err?.data?.statusCode ??
      err?.statusCode ??
      null,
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
    this.messageCaches = new Map();

    this.store = {
      loadMessage: async (jid, id) => this.loadMessage(jid, id)
    };

    fs.mkdirSync(this.sessionsDir, { recursive: true });
    fs.mkdirSync(this.dataDir, { recursive: true });
    fs.mkdirSync(this.tempDir, { recursive: true });
  }

  getMessageCache(sessionId) {
    const safeId = sanitizeSessionId(sessionId) || "default";
    let cache = this.messageCaches.get(safeId);
    if (!cache) {
      cache = new Map();
      this.messageCaches.set(safeId, cache);
    }
    return cache;
  }

  cacheMessages(sessionId, messages = []) {
    if (!Array.isArray(messages) || !messages.length) return;
    const cache = this.getMessageCache(sessionId);

    for (const msg of messages) {
      const jid = msg?.key?.remoteJid;
      const id = msg?.key?.id;
      if (!jid || !id || !msg?.message) continue;

      const key = `${jid}:${id}`;
      cache.delete(key);
      cache.set(key, msg);

      while (cache.size > MAX_CACHED_MESSAGES_PER_SESSION) {
        const oldestKey = cache.keys().next().value;
        if (!oldestKey) break;
        cache.delete(oldestKey);
      }
    }
  }

  loadMessage(jid, id) {
    if (!id) return null;

    for (const cache of this.messageCaches.values()) {
      if (jid && cache.has(`${jid}:${id}`)) {
        return cache.get(`${jid}:${id}`);
      }
    }

    for (const cache of this.messageCaches.values()) {
      for (const [key, value] of cache.entries()) {
        if (key.endsWith(`:${id}`)) {
          return value;
        }
      }
    }

    return null;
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
    const previous = this.locks.get(key) || Promise.resolve();

    let release;
    const next = new Promise(resolve => {
      release = resolve;
    });

    const chain = previous.then(() => next);
    this.locks.set(key, chain);

    await previous;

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

  getStats() {
    let connectedSessions = 0;
    let connectingSessions = 0;
    let pairingSessions = 0;
    let savedSessions = 0;

    for (const state of this.states.values()) {
      if (state?.state === "connected") connectedSessions++;
      if (["starting", "connecting"].includes(state?.state)) connectingSessions++;
      if (state?.state === "pairing") pairingSessions++;
    }

    try {
      for (const entry of fs.readdirSync(this.sessionsDir, { withFileTypes: true })) {
        if (!entry.isDirectory()) continue;
        const creds = path.join(this.sessionsDir, entry.name, "creds.json");
        if (fs.existsSync(creds)) savedSessions++;
      }
    } catch (error) {
      console.warn("[SESSION STATS] Could not count saved sessions:", error?.message || error);
    }

    return {
      // activeSessions includes every live socket and remains the capacity metric.
      activeSessions: this.sockets.size,
      connectedSessions,
      connectingSessions,
      pairingSessions,
      savedSessions,
      pairingInFlight: this.pairingInFlight.size,
      maxSessions: this.maxSessions
    };
  }

  cleanupExpiredPending(now = Date.now()) {
    for (const [sid, expiresAt] of this.pendingExpiresAt.entries()) {
      if (
        expiresAt <= now &&
        !this.hasSavedCreds(sid) &&
        !this.pairingInFlight.has(sid)
      ) {
        this.pendingExpiresAt.delete(sid);
        this.closeSession(sid, false).catch(() => {});
      }
    }
  }

  waitForHandshake(sock, timeoutMs = 20000) {
    if (!sock) {
      return Promise.reject(new Error("Socket not initialized"));
    }

    if (sock.ws?.readyState === 1) {
      return Promise.resolve();
    }

    return new Promise((resolve, reject) => {
      let settled = false;
      let timer;

      const cleanup = () => {
        clearTimeout(timer);
        try {
          sock.ev.off("connection.update", onUpdate);
        } catch {}
      };

      const finish = error => {
        if (settled) return;
        settled = true;
        cleanup();

        if (error) reject(error);
        else resolve();
      };

      const onUpdate = update => {
        if (
          sock.ws?.readyState === 1 ||
          update?.connection === "open" ||
          update?.qr
        ) {
          finish();
        } else if (update?.connection === "close") {
          const meta = extractDisconnectMeta(
            update?.lastDisconnect?.error
          );
          finish(new Error(meta.message));
        }
      };

      timer = setTimeout(() => {
        finish(new Error("Connection handshake timed out."));
      }, timeoutMs);

      timer.unref?.();
      sock.ev.on("connection.update", onUpdate);
    });
  }

  scheduleReconnect(sessionId, handlers = {}, delayMs = 1500) {
    const safeId = sanitizeSessionId(sessionId);
    if (!safeId || this.loggedOutSet.has(safeId)) return;

    this.clearReconnectTimer(safeId);

    const timer = setTimeout(async () => {
      this.reconnectTimers.delete(safeId);

      if (this.loggedOutSet.has(safeId)) return;

      if (this.pairingInFlight.has(safeId)) {
        this.scheduleReconnect(safeId, handlers, 2000);
        return;
      }

      const current = this.sockets.get(safeId);
      const currentState = this.states.get(safeId)?.state;

      if (
        current &&
        ["connected", "connecting", "pairing"].includes(currentState)
      ) {
        return;
      }

      try {
        console.log(
          `[WA] session=${maskSessionId(safeId)} reconnect_start=true`
        );

        await this.createSocket(safeId, handlers, { force: true });
      } catch (error) {
        const attempt =
          (this.reconnectAttempts.get(safeId) || 0) + 1;

        this.reconnectAttempts.set(safeId, attempt);

        const retryDelay = Math.min(
          4000 * Math.pow(2, Math.min(attempt - 1, 4)),
          60000
        );

        console.error(
          `[WA] reconnect failed session=${maskSessionId(safeId)}:`,
          error?.message || error
        );

        if (this.hasSavedCreds(safeId)) {
          this.scheduleReconnect(safeId, handlers, retryDelay);
        }
      }
    }, delayMs);

    timer.unref?.();
    this.reconnectTimers.set(safeId, timer);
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
        markOnlineOnConnect: false,
        getMessage: async key => {
          const cached = this.loadMessage(key?.remoteJid, key?.id);
          return cached?.message || undefined;
        }
      });

      sock.store = {
        loadMessage: async (jid, id) => this.loadMessage(jid, id)
      };

      this.sockets.set(safeId, sock);
      sock.ev.on("creds.update", saveCreds);

      sock.ev.on("messages.upsert", async payload => {
        this.cacheMessages(safeId, payload?.messages);
        const handler = this.handlersMap.get(safeId) || handlers;

        if (typeof handler?.onMessages === "function") {
          try {
            await handler.onMessages(safeId, sock, payload);
          } catch (error) {
            console.error(
              "[WA] message handler error:",
              error?.message || error
            );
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
          this.clearReconnectTimer(safeId);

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
              console.error(
                "[WA] connected handler error:",
                error?.message || error
              );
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

        const isRestartRequired = meta.statusCode === 515;

        console.warn(
          `[WA] session=${maskSessionId(safeId)} state=close status=${meta.statusCode ?? "unknown"} error=${meta.name}:${meta.message} pairingInFlight=${isPairing} registered=${isRegistered}`
        );

        if (this.sockets.get(safeId) === sock) {
          this.sockets.delete(safeId);
        }

        const explicitLogout =
          isRegistered &&
          (
            meta.statusCode === DisconnectReason.loggedOut ||
            this.loggedOutSet.has(safeId)
          );

        if (!isRestartRequired && !isPairing && !inGrace && explicitLogout) {
          this.setState(safeId, "logged_out", {
            lastStatusCode: meta.statusCode,
            lastError: meta.message
          });

          await this.closeSession(safeId, true);

          if (typeof handler?.onLoggedOut === "function") {
            try {
              await handler.onLoggedOut(safeId);
            } catch (error) {
              console.error(
                "[WA] logout handler error:",
                error?.message || error
              );
            }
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

        if (isRestartRequired && isRegistered && this.hasSavedCreds(safeId)) {
          console.log(
            `[WA] session=${maskSessionId(safeId)} restart_required=true`
          );

          this.scheduleReconnect(safeId, handler, 1500);
          return;
        }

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

        this.scheduleReconnect(safeId, handler, delayMs);
      });

      return sock;
    });
  }

  async requestPairingCode(sessionId, phone, handlers = {}) {
    const safeId = sanitizeSessionId(sessionId);
    const cleanPhone = normalizePhone(phone);

    if (!safeId) throw new Error("Invalid session ID");

    if (!/^\d{8,15}$/.test(cleanPhone)) {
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

      if (!sock || typeof sock.requestPairingCode !== "function") {
        throw new Error("WhatsApp pairing API unavailable on socket.");
      }

      this.setState(safeId, "pairing", { lastError: null });

      this.pendingExpiresAt.set(
        safeId,
        Date.now() + this.pairingTtlMs
      );

      await this.waitForHandshake(sock, 20000);

      let timeout;

      try {
        const rawCode = await Promise.race([
          sock.requestPairingCode(cleanPhone),
          new Promise((_, reject) => {
            timeout = setTimeout(
              () => reject(new Error("Pairing code request timed out.")),
              30000
            );
            timeout.unref?.();
          })
        ]);

        const pairingCode = String(rawCode || "").trim();

        if (!pairingCode) {
          throw new Error("Empty pairing code returned by WhatsApp.");
        }

        console.log(
          `[WA] session=${maskSessionId(safeId)} pairing_code_issued=true`
        );

        return pairingCode;
      } finally {
        if (timeout) clearTimeout(timeout);
      }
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

    if (removeCreds) {
      this.loggedOutSet.add(safeId);
      this.messageCaches.delete(safeId);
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

    if (removeCreds) {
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
}

module.exports = {
  SessionManager,
  sanitizeSessionId,
  normalizePhone
};
