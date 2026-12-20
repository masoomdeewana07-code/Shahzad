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

function getSessionPath(sessionId) {
  const safeId = String(sessionId).replace(/[^a-zA-Z0-9_-]/g, "_");
  return path.resolve(config.sessionDir, safeId);
}

function listSessions() {
  const base = path.resolve(config.sessionDir);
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

class SessionManager {
  constructor() {
    this.sockets = new Map();
    this.statuses = new Map();
    this.pairingCodes = new Map();
  }

  getStatus(sessionId) {
    return this.statuses.get(sessionId) || { status: "idle" };
  }

  async closeSession(sessionId, removeFiles = false) {
    const sock = this.sockets.get(sessionId);
    if (sock) {
      try {
        sock.ev.removeAllListeners();
        await sock.logout?.().catch(() => {});
        sock.ws?.close?.();
      } catch (_) {}
      this.sockets.delete(sessionId);
    }
    this.pairingCodes.delete(sessionId);
    this.statuses.set(sessionId, { status: "closed", updatedAt: Date.now() });

    if (removeFiles) {
      deleteSession(sessionId);
    }
  }

  async createSession(sessionId, handlers = {}) {
    await this.closeSession(sessionId, false);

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
      browser: [config.botName || "SHAHZAD MD", "Chrome", "1.0.0"]
    });

    this.sockets.set(sessionId, sock);
    this.statuses.set(sessionId, { status: "connecting", updatedAt: Date.now() });

    sock.ev.on("creds.update", saveCreds);

    sock.ev.on("connection.update", async (update) => {
      const { connection, lastDisconnect } = update;

      if (connection === "open") {
        this.statuses.set(sessionId, {
          status: "connected",
          updatedAt: Date.now()
        });
        handlers.onConnected?.(sock, sessionId);
      } else if (connection === "close") {
        const code = lastDisconnect?.error?.output?.statusCode;
        const loggedOut = code === DisconnectReason.loggedOut;

        this.statuses.set(sessionId, {
          status: loggedOut ? "logged_out" : "disconnected",
          code,
          updatedAt: Date.now()
        });

        if (loggedOut) {
          await this.closeSession(sessionId, true);
        } else if (handlers.autoReconnect !== false) {
          setTimeout(() => {
            this.createSession(sessionId, handlers).catch(() => {});
          }, 3000);
        }
      }
    });

    sock.ev.on("messages.upsert", async ({ messages, type }) => {
      if (type !== "notify") return;
      for (const msg of messages || []) {
        await handlers.onMessage?.(sock, msg, sessionId);
      }
    });

    return sock;
  }

  async requestPairingCode(sessionId, phone) {
    const sock =
      this.sockets.get(sessionId) ||
      (await this.createSession(sessionId, { autoReconnect: false }));

    const cleanPhone = String(phone).replace(/\D/g, "");
    const code = await sock.requestPairingCode(cleanPhone);
    this.pairingCodes.set(sessionId, code);
    this.statuses.set(sessionId, {
      status: "pairing",
      phone: cleanPhone,
      updatedAt: Date.now()
    });
    return code;
  }
}

module.exports = {
  SessionManager,
  listSessions,
  deleteSession,
  getSessionPath
};
