const fs = require("fs");
const path = require("path");
const config = require("../config");
const { ensureDir } = require("./database");

let baileysModule = null;
try {
  baileysModule = require("@whiskeysockets/baileys");
} catch (_) {
  baileysModule = null;
}

const DEFAULT_MAX_CONCURRENT_MEMORY_SESSIONS = Math.min(config.maxSessions, 250);

function sanitizeSessionId(sessionId) {
  const clean = String(sessionId || "")
    .trim()
    .replace(/[^a-zA-Z0-9_-]/g, "_");
  if (!/^user_[1-9]\d{7,14}$/.test(clean) && !/^[a-zA-Z0-9_-]{3,40}$/.test(clean)) {
    throw new Error("Invalid session ID");
  }
  return clean;
}

function normalizePhone(phone) {
  const digits = String(phone || "").replace(/\D/g, "");
  if (!/^[1-9]\d{7,14}$/.test(digits)) {
    throw new Error("Invalid WhatsApp phone number");
  }
  return digits;
}

class SessionManager {
  constructor(options = {}) {
    this.sessionsDir = path.resolve(options.sessionsDir || config.sessionsDir);
    this.maxSessions = Math.max(1, Number(options.maxSessions || config.maxSessions));
    this.softLimit = Math.min(this.maxSessions, DEFAULT_MAX_CONCURRENT_MEMORY_SESSIONS);
    this.pendingTtlMs = Math.max(30_000, Number(options.pendingTtlMs || config.pairingCodeTtlSeconds * 1000));

    this.sockets = new Map();
    this.statuses = new Map();
    this.pendingPairs = new Map();
    this.locks = new Map();

    ensureDir(this.sessionsDir);
    ensureDir(config.tempDir);
    this._startCleanupTimer();
  }

  _startCleanupTimer() {
    const timer = setInterval(() => {
      this.cleanupExpiredPending();
    }, 60_000);
    timer.unref?.();
  }

  getSessionDir(sessionId) {
    const safeId = sanitizeSessionId(sessionId);
    const dir = path.resolve(this.sessionsDir, safeId);
    if (!dir.startsWith(this.sessionsDir + path.sep)) {
      throw new Error("Session path traversal blocked");
    }
    return dir;
  }

  hasSavedCreds(sessionId) {
    const dir = this.getSessionDir(sessionId);
    return fs.existsSync(path.join(dir, "creds.json"));
  }

  cleanupExpiredPending() {
    const now = Date.now();
    for (const [sessionId, meta] of this.pendingPairs.entries()) {
      const currentStatus = this.statuses.get(sessionId)?.status;
      if (currentStatus === "connected") {
        this.pendingPairs.delete(sessionId);
        continue;
      }
      if (now - meta.createdAt > this.pendingTtlMs) {
        this.pendingPairs.delete(sessionId);
        if (!this.hasSavedCreds(sessionId)) {
          this.closeSession(sessionId, false).catch(() => {});
        }
      }
    }
  }

  async _withLock(sessionId, fn) {
    const prev = this.locks.get(sessionId) || Promise.resolve();
    const current = prev.then(fn, fn);
    this.locks.set(sessionId, current.catch(() => {}));
    return current;
  }

  getStatus(sessionId) {
    try {
      const safeId = sanitizeSessionId(sessionId);
      const entry = this.statuses.get(safeId);
      if (entry) return entry;
      if (this.hasSavedCreds(safeId)) {
        return { sessionId: safeId, status: "saved_offline", updatedAt: null };
      }
      return { sessionId: safeId, status: "not_found", updatedAt: null };
    } catch (_) {
      return { sessionId, status: "invalid", updatedAt: null };
    }
  }

  getStats() {
    let connected = 0;
    let pairing = 0;
    for (const entry of this.statuses.values()) {
      if (entry.status === "connected") connected += 1;
      if (entry.status === "pairing") pairing += 1;
    }
    return {
      activeSockets: this.sockets.size,
      connectedSessions: connected,
      pairingSessions: pairing,
      maxSessions: this.maxSessions,
      recommendedConcurrentLimit: this.softLimit
    };
  }

  async createSocket(sessionId, handlers = {}) {
    const safeId = sanitizeSessionId(sessionId);
    if (!baileysModule?.default || !baileysModule?.useMultiFileAuthState) {
      throw new Error("Baileys library is not installed or unavailable.");
    }

    const sessionDir = this.getSessionDir(safeId);
    ensureDir(sessionDir);

    const { state, saveCreds } = await baileysModule.useMultiFileAuthState(sessionDir);
    const version = baileysModule.fetchLatestBaileysVersion
      ? (await baileysModule.fetchLatestBaileysVersion().catch(() => ({ version: undefined }))).version
      : undefined;

    const sock = baileysModule.default({
      version,
      auth: state,
      printQRInTerminal: false,
      browser: [config.botName, "Chrome", "1.0.0"],
      markOnlineOnConnect: false
    });

    sock.ev.on("creds.update", saveCreds);

    sock.ev.on("connection.update", async (update) => {
      const { connection, lastDisconnect } = update;
      if (connection === "open") {
        this.pendingPairs.delete(safeId);
        this.statuses.set(safeId, {
          sessionId: safeId,
          status: "connected",
          updatedAt: new Date().toISOString()
        });
        handlers.onConnected?.(safeId, sock);
      } else if (connection === "close") {
        const statusCode = lastDisconnect?.error?.output?.statusCode;
        const loggedOut = statusCode === baileysModule.DisconnectReason?.loggedOut;

        this.sockets.delete(safeId);
        if (loggedOut) {
          this.pendingPairs.delete(safeId);
          this.statuses.set(safeId, {
            sessionId: safeId,
            status: "logged_out",
            updatedAt: new Date().toISOString()
          });
          this._deleteSessionFolder(safeId);
          handlers.onLoggedOut?.(safeId);
        } else {
          this.statuses.set(safeId, {
            sessionId: safeId,
            status: "disconnected",
            updatedAt: new Date().toISOString()
          });
          setTimeout(() => {
            if (this.hasSavedCreds(safeId) && !this.sockets.has(safeId)) {
              this.createSocket(safeId, handlers).catch((err) => {
                console.error(`[SESSION RECONNECT ERROR] ${safeId}:`, err?.message || err);
              });
            }
          }, 4000).unref?.();
        }
      }
    });

    if (typeof handlers.onMessages === "function") {
      sock.ev.on("messages.upsert", (payload) => handlers.onMessages(safeId, sock, payload));
    }

    this.sockets.set(safeId, sock);
    this.statuses.set(safeId, {
      sessionId: safeId,
      status: "starting",
      updatedAt: new Date().toISOString()
    });

    return sock;
  }

  async requestPairingCode(sessionId, phone, handlers = {}) {
    const safeId = sanitizeSessionId(sessionId);
    const cleanPhone = normalizePhone(phone);

    return this._withLock(safeId, async () => {
      const currentStatus = this.statuses.get(safeId)?.status;
      if (currentStatus === "connected" && this.sockets.has(safeId)) {
        return null;
      }

      if (this.sockets.size >= this.softLimit && !this.sockets.has(safeId)) {
        throw new Error(
          `Concurrent memory limit reached (${this.softLimit} active sockets). Try again later.`
        );
      }

      const sock = this.sockets.get(safeId) || (await this.createSocket(safeId, handlers));

      if (typeof sock.requestPairingCode !== "function") {
        throw new Error("Baileys socket does not support requestPairingCode.");
      }

      this.statuses.set(safeId, {
        sessionId: safeId,
        status: "pairing",
        updatedAt: new Date().toISOString()
      });
      this.pendingPairs.set(safeId, { phone: cleanPhone, createdAt: Date.now() });

      const code = await sock.requestPairingCode(cleanPhone);
      return code;
    });
  }

  async restoreSavedSessions(handlers = {}) {
    if (!fs.existsSync(this.sessionsDir)) return [];
    const entries = fs.readdirSync(this.sessionsDir, { withFileTypes: true });
    const restored = [];

    for (const entry of entries) {
      if (!entry.isDirectory()) continue;
      if (this.sockets.size >= this.softLimit) {
        console.warn(`[SESSION] Soft concurrent limit (${this.softLimit}) reached during restore.`);
        break;
      }
      const credsFile = path.join(this.sessionsDir, entry.name, "creds.json");
      if (!fs.existsSync(credsFile)) continue;

      try {
        await this.createSocket(entry.name, handlers);
        restored.push(entry.name);
      } catch (err) {
        console.error(`[SESSION RESTORE ERROR] ${entry.name}:`, err?.message || err);
      }
    }
    return restored;
  }

  _deleteSessionFolder(sessionId) {
    const dir = this.getSessionDir(sessionId);
    if (fs.existsSync(dir)) {
      fs.rmSync(dir, { recursive: true, force: true });
    }
  }

  async closeSession(sessionId, removeCreds = false) {
    const safeId = sanitizeSessionId(sessionId);
    const sock = this.sockets.get(safeId);
    this.pendingPairs.delete(safeId);
    this.sockets.delete(safeId);

    if (sock) {
      try {
        sock.end?.(new Error("Session closed"));
      } catch (_) {}
    }

    if (removeCreds) {
      this._deleteSessionFolder(safeId);
      this.statuses.set(safeId, {
        sessionId: safeId,
        status: "removed",
        updatedAt: new Date().toISOString()
      });
    } else {
      this.statuses.set(safeId, {
        sessionId: safeId,
        status: "closed",
        updatedAt: new Date().toISOString()
      });
    }
  }
}

module.exports = {
  SessionManager,
  sanitizeSessionId,
  normalizePhone
};
