const fs = require("fs");
const path = require("path");
const pino = require("pino");
const {
  default: makeWASocket,
  useMultiFileAuthState,
  DisconnectReason,
  fetchLatestBaileysVersion,
} = require("@whiskeysockets/baileys");

const config = require("../config");

function sanitizeSessionId(sessionId = "default") {
  const clean = String(sessionId).replace(/[^a-zA-Z0-9_-]/g, "_");
  return clean || "default";
}

function getSessionPath(sessionId = "default") {
  const id = sanitizeSessionId(sessionId);
  return path.resolve(config.sessionDir, id);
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
  if (fs.existsSync(dir)) {
    fs.rmSync(dir, { recursive: true, force: true });
  }
}

class SessionManager {
  constructor() {
    this.sockets = new Map();
    this.statuses = new Map();
  }

  getStatus(sessionId = "default") {
    const id = sanitizeSessionId(sessionId);
    return this.statuses.get(id) || { sessionId: id, status: "disconnected" };
  }

  async connectSession(sessionId = "default", handlers = {}) {
    const id = sanitizeSessionId(sessionId);
    const sessionPath = getSessionPath(id);
    fs.mkdirSync(sessionPath, { recursive: true });

    const { state, saveCreds } = await useMultiFileAuthState(sessionPath);
    const { version } = await fetchLatestBaileysVersion();

    const sock = makeWASocket({
      version,
      logger: pino({ level: config.logLevel }),
      auth: state,
      printQRInTerminal: id === "default",
      browser: [config.botName, "Chrome", "1.0.0"],
    });

    this.sockets.set(id, sock);
    this.statuses.set(id, { sessionId: id, status: "connecting", updatedAt: Date.now() });

    sock.ev.on("creds.update", saveCreds);

    sock.ev.on("connection.update", ({ connection, lastDisconnect }) => {
      if (connection === "open") {
        this.statuses.set(id, { sessionId: id, status: "connected", updatedAt: Date.now() });
        console.log(`[${config.botName}] Session "${id}" connected.`);
      } else if (connection === "close") {
        const code = lastDisconnect?.error?.output?.statusCode;
        const loggedOut = code === DisconnectReason.loggedOut;
        this.statuses.set(id, {
          sessionId: id,
          status: loggedOut ? "logged_out" : "disconnected",
          code,
          updatedAt: Date.now(),
        });
        if (!loggedOut) {
          setTimeout(() => this.connectSession(id, handlers), 3000);
        }
      }
    });

    sock.ev.on("messages.upsert", async ({ messages, type }) => {
      if (type !== "notify" || !handlers.onMessage) return;
      for (const msg of messages) {
        if (!msg.message || msg.key.fromMe) continue;
        await handlers.onMessage(sock, msg, id);
      }
    });

    if (handlers.onReaction) {
      sock.ev.on("messages.reaction", (r) => handlers.onReaction(sock, r, id));
    }

    if (handlers.onGroupUpdate) {
      sock.ev.on("group-participants.update", (u) => handlers.onGroupUpdate(sock, u, id));
    }

    return sock;
  }

  async requestPairingCode(sessionId, phoneNumber) {
    const id = sanitizeSessionId(sessionId);
    const cleanPhone = String(phoneNumber).replace(/\D/g, "");
    const sock = this.sockets.get(id);
    if (!sock) {
      throw new Error(`Session "${id}" is not initialized yet.`);
    }
    const code = await sock.requestPairingCode(cleanPhone);
    return code;
  }
}

module.exports = {
  SessionManager,
  sanitizeSessionId,
  getSessionPath,
  listSessions,
  deleteSession,
};
