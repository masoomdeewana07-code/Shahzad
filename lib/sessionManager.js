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

class SessionManager extends EventEmitter {
  constructor(options = {}) {
    super();
    this.sessionsDir = path.resolve(options.sessionsDir || "./session");
    this.dataDir = path.resolve(options.dataDir || "./database");
    this.tempDir = path.resolve(options.tempDir || "./temp");
    this.maxSessions = Number(options.maxSessions || 1000);
    this.pairingTtlMs = Number(options.pairingCodeTtlSeconds || 300) * 1000;

    this.sockets = new Map();
    this.states = new Map();
    this.locks = new Map();
    this.reconnectTimers = new Map();
    this.reconnectAttempts = new Map();
    this.pendingExpiresAt = new Map();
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
      const dir = this.getSessionDir(sessionId);
      return fs.existsSync(path.join(dir, "creds.json"));
    } catch {
      return false;
    }
  }

  async withLock(sessionId, fn) {
    const key = sanitizeSessionId(sessionId);
    const prev = this.locks.get(key) || Promise.resolve();
    let release;
    const next = new Promise((resolve) => {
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
    const prev = this.states.get(key) || {};
    this.states.set(key, {
      ...prev,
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
      updatedAt: info?.updatedAt ?? null
    };
  }

  getStats() {
    let activeSockets = 0;
    let connected = 0;
    for (const [id, sock] of this.sockets.entries()) {
      if (sock) activeSockets += 1;
      if (this.states.get(id)?.state === "connected") connected += 1;
    }
    return {
      activeSockets,
      connected,
      trackedSessions: this.states.size,
      maxSessions: this.maxSessions
    };
  }

  cleanupExpiredPending(now = Date.now()) {
    for (const [sessionId, exp] of this.pendingExpiresAt.entries()) {
      if (exp <= now && !this.hasSavedCreds(sessionId)) {
        this.pendingExpiresAt.delete(sessionId);
        this.closeSession(sessionId, false).catch(() => {});
      }
    }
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
      if (existingSock && !options.force && (currentState === "connected" || currentState === "connecting" || currentState === "pairing")) {
        return existingSock;
      }

      if (existingSock) {
        try {
          existingSock.ev.removeAllListeners();
          existingSock.end?.(new Error("Replacing socket"));
        } catch {}
        this.sockets.delete(safeId);
      }

      if (this.sockets.size >= this.maxSessions && !this.hasSavedCreds(safeId)) {
        throw new Error("Maximum session capacity reached");
      }

      this.handlersMap.set(safeId, handlers);
      this.setState(safeId, "starting", { lastStatusCode: null });

      const sessionDir = this.getSessionDir(safeId);
      fs.mkdirSync(sessionDir, { recursive: true });

      const { state, saveCreds } = await useMultiFileAuthState(sessionDir);
      let version;
      try {
        const fetched = await fetchLatestBaileysVersion();
        version = fetched.version;
      } catch {
        version = undefined;
      }

      this.setState(safeId, "connecting");
      const sock = makeWASocket({
        version,
        auth: state,
        printQRInTerminal: false,
        browser: Browsers.ubuntu("Chrome"),
        syncFullHistory: false,
        markOnlineOnConnect: false
      });

      this.sockets.set(safeId, sock);
      sock.ev.on("creds.update", saveCreds);

      sock.ev.on("messages.upsert", async (payload) => {
        const h = this.handlersMap.get(safeId) || handlers;
        if (typeof h?.onMessages === "function") {
          await h.onMessages(safeId, sock, payload);
        }
      });

      sock.ev.on("connection.update", async (update) => {
        const { connection, lastDisconnect } = update || {};
        const h = this.handlersMap.get(safeId) || handlers;

        if (connection === "open") {
          this.reconnectAttempts.delete(safeId);
          this.pendingExpiresAt.delete(safeId);
          this.setState(safeId, "connected", { lastStatusCode: 200 });
          console.log(`[WA] session=${maskSessionId(safeId)} state=open`);
          if (typeof h?.onConnected === "function") {
            h.onConnected(safeId, sock);
          }
          return;
        }

        if (connection === "close") {
          const err = lastDisconnect?.error;
          const statusCode =
            err?.output?.statusCode ??
            err?.data?.statusCode ??
            err?.statusCode ??
            null;
          const reasonText = err?.message || "Connection Closed";

          console.warn(
            `[WA] session=${maskSessionId(safeId)} state=close status=${statusCode ?? "unknown"} reason=${reasonText}`
          );

          this.sockets.delete(safeId);

          if (statusCode === DisconnectReason.loggedOut || this.loggedOutSet.has(safeId)) {
            this.setState(safeId, "logged_out", { lastStatusCode: statusCode });
            await this.closeSession(safeId, true);
            if (typeof h?.onLoggedOut === "function") {
              await h.onLoggedOut(safeId);
            }
            return;
          }

          this.setState(safeId, "disconnected", { lastStatusCode: statusCode });
          this.emit("socket.close", { sessionId: safeId, statusCode, reason: reasonText });

          const attempt = (this.reconnectAttempts.get(safeId) || 0) + 1;
          this.reconnectAttempts.set(safeId, attempt);
          const delayMs = Math.min(4000 * Math.pow(2, Math.min(attempt - 1, 4)), 60000);

          this.clearReconnectTimer(safeId);
          const timer = setTimeout(() => {
            if (this.loggedOutSet.has(safeId)) return;
            this.createSocket(safeId, h, { force: true }).catch((reErr) => {
              console.error(`[WA] reconnect failed session=${maskSessionId(safeId)}:`, reErr?.message || reErr);
            });
          }, delayMs);
          timer.unref?.();
          this.reconnectTimers.set(safeId, timer);
        }
      });

      return sock;
    });
  }

  async requestPairingCode(sessionId, phone, handlers = {}) {
    const safeId = sanitizeSessionId(sessionId);
    const cleanPhone = normalizePhone(phone);
    if (!safeId) throw new Error("Invalid session ID");
    if (!/^\d{10,15}$/.test(cleanPhone)) throw new Error("Invalid phone number");

    const sock = await this.createSocket(safeId, handlers);
    this.setState(safeId, "pairing");
    this.pendingExpiresAt.set(safeId, Date.now() + this.pairingTtlMs);

    if (typeof sock.requestPairingCode !== "function") {
      this.setState(safeId, "failed");
      throw new Error("Pairing code API unavailable on socket");
    }

    const rawCode = await sock.requestPairingCode(cleanPhone);
    const pairingCode = String(rawCode || "").trim();
    if (!pairingCode) {
      this.setState(safeId, "failed");
      throw new Error("Empty pairing code returned by WhatsApp");
    }

    return pairingCode;
  }

  async restoreSavedSessions(handlers = {}) {
    if (!fs.existsSync(this.sessionsDir)) return [];
    const entries = fs.readdirSync(this.sessionsDir, { withFileTypes: true });
    const restored = [];

    for (const entry of entries) {
      if (!entry.isDirectory()) continue;
      const sid = sanitizeSessionId(entry.name);
      if (!sid || !this.hasSavedCreds(sid)) continue;
      try {
        await this.createSocket(sid, handlers);
        restored.push(sid);
      } catch (err) {
        this.setState(sid, "failed");
        console.error(`[WA] restore failed session=${maskSessionId(sid)}:`, err?.message || err);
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
        sock.end?.(new Error("Session closed"));
      } catch {}
      this.sockets.delete(safeId);
    }

    this.handlersMap.delete(safeId);

    if (shouldRemoveCreds) {
      this.pendingExpiresAt.delete(safeId);
      const dir = this.getSessionDir(safeId);
      if (fs.existsSync(dir)) {
        fs.rmSync(dir, { recursive: true, force: true });
      }
      this.setState(safeId, "logged_out");
    } else {
      this.setState(safeId, this.hasSavedCreds(safeId) ? "disconnected" : "expired");
    }
  }
}

module.exports = {
  SessionManager,
  sanitizeSessionId,
  normalizePhone
};
