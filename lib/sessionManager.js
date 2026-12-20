const fs = require("fs");
const path = require("path");
const pino = require("pino");
const {
  default: makeWASocket,
  useMultiFileAuthState,
  DisconnectReason,
  fetchLatestBaileysVersion
} = require("@whiskeysockets/baileys");
const config = require("../config");

const MAX_SESSIONS = Math.max(
  1,
  Number(config.maxSessions || process.env.MAX_SESSIONS || 1000)
);

function getBaseSessionDir() {
  return path.resolve(config.sessionDir || "./sessions");
}

function normalizeSessionId(sessionId) {
  return String(sessionId || "")
    .replace(/[^a-zA-Z0-9_-]/g, "_")
    .replace(/^_+/, "")
    .slice(0, 64);
}

function getSessionPath(sessionId) {
  const safeId = normalizeSessionId(sessionId);
  if (!safeId) {
    throw new Error("Invalid session ID");
  }
  const base = getBaseSessionDir();
  const resolved = path.resolve(base, safeId);
  if (!resolved.startsWith(base + path.sep) && resolved !== base) {
    throw new Error("Invalid session path");
  }
  return resolved;
}

function hasSavedCreds(sessionId) {
  try {
    const dir = getSessionPath(sessionId);
    return fs.existsSync(path.join(dir, "creds.json"));
  } catch (_) {
    return false;
  }
}

function listSessions() {
  const base = getBaseSessionDir();
  if (!fs.existsSync(base)) return [];
  return fs
    .readdirSync(base, { withFileTypes: true })
    .filter((d) => d.isDirectory())
    .map((d) => d.name);
}

function deleteSession(sessionId) {
  const dir = getSessionPath(sessionId);
  try {
    if (fs.existsSync(dir)) {
      fs.rmSync(dir, { recursive: true, force: true });
    }
  } catch (_) {}
}

function formatPairingCode(code) {
  const clean = String(code || "").replace(/[^A-Za-z0-9]/g, "").toUpperCase();
  if (!clean) return "";
  return clean.match(/.{1,4}/g)?.join("-") || clean;
}

class SessionManager {
  constructor(options = {}) {
    this.maxSessions = Math.max(1, Number(options.maxSessions || MAX_SESSIONS));
    this.sockets = new Map();
    this.statuses = new Map();
    this.pairingCodes = new Map();
    this.reconnectTimers = new Map();
    this.pendingCreates = new Map();
    this.handlersBySession = new Map();
  }

  getStatus(sessionId) {
    const id = normalizeSessionId(sessionId);
    return this.statuses.get(id) || { status: "idle" };
  }

  getPairingCode(sessionId) {
    const id = normalizeSessionId(sessionId);
    return this.pairingCodes.get(id) || null;
  }

  getStats() {
    let connected = 0;
    let pairing = 0;
    for (const st of this.statuses.values()) {
      if (st.status === "connected") connected += 1;
      if (st.status === "pairing") pairing += 1;
    }
    return {
      activeSockets: this.sockets.size,
      connected,
      pairing,
      savedSessions: listSessions().length,
      maxSessions: this.maxSessions
    };
  }

  clearReconnectTimer(sessionId) {
    const timer = this.reconnectTimers.get(sessionId);
    if (timer) {
      clearTimeout(timer);
      this.reconnectTimers.delete(sessionId);
    }
  }

  async closeSession(sessionId, removeFiles = false, options = {}) {
    const id = normalizeSessionId(sessionId);
    if (!id) return;

    this.clearReconnectTimer(id);

    const sock = this.sockets.get(id);
    if (sock) {
      try {
        sock.ev.removeAllListeners();
        if (options.logout === true || removeFiles === true) {
          await sock.logout?.().catch(() => {});
        }
        sock.ws?.close?.();
      } catch (_) {}
      this.sockets.delete(id);
    }

    this.pairingCodes.delete(id);
    this.handlersBySession.delete(id);
    this.statuses.set(id, {
      status: removeFiles ? "deleted" : "closed",
      updatedAt: Date.now()
    });

    if (removeFiles) {
      deleteSession(id);
    }
  }

  async createSession(sessionId, handlers = {}) {
    const id = normalizeSessionId(sessionId);
    if (!id) {
      throw new Error("Invalid session ID");
    }

    if (this.pendingCreates.has(id)) {
      return this.pendingCreates.get(id);
    }

    const existsInMemory = this.sockets.has(id);
    const existsOnDisk = hasSavedCreds(id);
    if (!existsInMemory && !existsOnDisk && this.sockets.size >= this.maxSessions) {
      throw new Error(`Maximum session limit (${this.maxSessions}) reached`);
    }

    const task = this._createSessionInternal(id, handlers).finally(() => {
      this.pendingCreates.delete(id);
    });

    this.pendingCreates.set(id, task);
    return task;
  }

  async _createSessionInternal(sessionId, handlers = {}) {
    await this.closeSession(sessionId, false);
    this.handlersBySession.set(sessionId, handlers);

    const sessionDir = getSessionPath(sessionId);
    fs.mkdirSync(sessionDir, { recursive: true });

    const { state, saveCreds } = await useMultiFileAuthState(sessionDir);
    const { version } = await fetchLatestBaileysVersion().catch(() => ({
      version: [6, 7, 16]
    }));

    const sock = makeWASocket({
      version,
      auth: state,
      printQRInTerminal: false,
      logger: pino({ level: "silent" }),
      browser: [config.botName || "SHAHZAD MD", "Chrome", "1.0.0"],
      markOnlineOnConnect: false,
      syncFullHistory: false
    });

    this.sockets.set(sessionId, sock);
    this.statuses.set(sessionId, {
      status: state.creds?.registered ? "connecting" : "awaiting_pair",
      registered: Boolean(state.creds?.registered),
      updatedAt: Date.now()
    });

    sock.ev.on("creds.update", saveCreds);

    sock.ev.on("connection.update", async (update) => {
      const { connection, lastDisconnect } = update;
      const currentHandlers = this.handlersBySession.get(sessionId) || handlers;

      if (connection === "open") {
        this.pairingCodes.delete(sessionId);
        this.statuses.set(sessionId, {
          status: "connected",
          registered: true,
          updatedAt: Date.now()
        });
        currentHandlers.onConnected?.(sock, sessionId);
      } else if (connection === "close") {
        const code = lastDisconnect?.error?.output?.statusCode;
        const loggedOut = code === DisconnectReason.loggedOut;

        this.sockets.delete(sessionId);
        this.statuses.set(sessionId, {
          status: loggedOut ? "logged_out" : "disconnected",
          code,
          updatedAt: Date.now()
        });

        if (loggedOut) {
          await this.closeSession(sessionId, true, { logout: false });
          currentHandlers.onLoggedOut?.(sessionId);
        } else if (currentHandlers.autoReconnect !== false) {
          this.clearReconnectTimer(sessionId);
          const timer = setTimeout(() => {
            this.reconnectTimers.delete(sessionId);
            this.createSession(sessionId, currentHandlers).catch(() => {});
          }, 3000);
          this.reconnectTimers.set(sessionId, timer);
        }
      }
    });

    sock.ev.on("messages.upsert", async ({ messages, type }) => {
      if (type !== "notify") return;
      const currentHandlers = this.handlersBySession.get(sessionId) || handlers;
      for (const msg of messages || []) {
        await currentHandlers.onMessage?.(sock, msg, sessionId);
      }
    });

    return sock;
  }

  async requestPairingCode(sessionId, phone, handlers = {}) {
    const id = normalizeSessionId(sessionId);
    const cleanPhone = String(phone || "").replace(/\D/g, "");
    if (cleanPhone.length < 8 || cleanPhone.length > 15) {
      throw new Error("Invalid WhatsApp phone number");
    }

    const sock =
      this.sockets.get(id) ||
      (await this.createSession(id, { ...handlers, autoReconnect: true }));

    if (sock.authState?.creds?.registered) {
      this.statuses.set(id, {
        status: "connected",
        registered: true,
        phone: cleanPhone,
        updatedAt: Date.now()
      });
      return null;
    }

    let lastError = null;
    for (let attempt = 1; attempt <= 3; attempt += 1) {
      try {
        const rawCode = await sock.requestPairingCode(cleanPhone);
        const formatted = formatPairingCode(rawCode);
        this.pairingCodes.set(id, formatted);
        this.statuses.set(id, {
          status: "pairing",
          registered: false,
          phone: cleanPhone,
          updatedAt: Date.now()
        });
        return formatted;
      } catch (err) {
        lastError = err;
        await new Promise((r) => setTimeout(r, 800 * attempt));
      }
    }

    throw lastError || new Error("Failed to generate pairing code");
  }

  async restoreSessions(handlers = {}, concurrency = 5) {
    const folders = listSessions().slice(0, this.maxSessions);
    let index = 0;

    const worker = async () => {
      while (index < folders.length) {
        const folder = folders[index++];
        if (!hasSavedCreds(folder)) continue;
        try {
          await this.createSession(folder, { ...handlers, autoReconnect: true });
        } catch (_) {}
      }
    };

    const workers = Array.from(
      { length: Math.min(concurrency, folders.length || 1) },
      () => worker()
    );
    await Promise.all(workers);
  }
}

module.exports = {
  SessionManager,
  listSessions,
  deleteSession,
  getSessionPath,
  normalizeSessionId,
  formatPairingCode,
  MAX_SESSIONS
};
