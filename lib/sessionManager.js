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

function sanitizeSessionId(sessionId) {
  const id = String(sessionId || "");

  if (!/^[a-zA-Z0-9_-]{12,80}$/.test(id)) {
    throw new Error("Invalid session ID.");
  }

  return id;
}

function getSessionPath(sessionId) {
  const base = path.resolve(config.sessionDir);
  const target = path.resolve(
    base,
    sanitizeSessionId(sessionId)
  );

  if (!target.startsWith(base + path.sep)) {
    throw new Error("Invalid session path.");
  }

  return target;
}

function deleteSession(sessionId) {
  const dir = getSessionPath(sessionId);

  fs.rmSync(dir, {
    recursive: true,
    force: true
  });
}

function listSessions() {
  const base = path.resolve(config.sessionDir);

  if (!fs.existsSync(base)) return [];

  return fs.readdirSync(base, {
    withFileTypes: true
  })
    .filter(item =>
      item.isDirectory() &&
      /^[a-zA-Z0-9_-]{12,80}$/.test(item.name)
    )
    .map(item => item.name);
}

class SessionManager {
  constructor() {
    this.sockets = new Map();
    this.statuses = new Map();
    this.starting = new Map();
  }

  getStatus(sessionId) {
    const id = sanitizeSessionId(sessionId);

    return this.statuses.get(id) || {
      status: "disconnected"
    };
  }

  async createSession(sessionId, handlers = {}) {
    const id = sanitizeSessionId(sessionId);

    if (this.sockets.has(id)) {
      return this.sockets.get(id);
    }

    if (this.starting.has(id)) {
      return this.starting.get(id);
    }

    const promise = (async () => {
      const sessionPath = getSessionPath(id);

      fs.mkdirSync(sessionPath, {
        recursive: true,
        mode: 0o700
      });

      const {
        state,
        saveCreds
      } = await useMultiFileAuthState(sessionPath);

      const { version } =
        await fetchLatestBaileysVersion();

      const sock = makeWASocket({
        version,
        logger: pino({
          level: config.logLevel
        }),
        auth: state,
        printQRInTerminal: false,
        browser: [
          config.botName,
          "Chrome",
          "1.0.0"
        ],
        markOnlineOnConnect: false,
        syncFullHistory: false
      });

      this.sockets.set(id, sock);

      this.statuses.set(id, {
        status: "connecting",
        updatedAt: Date.now()
      });

      sock.ev.on("creds.update", saveCreds);

      sock.ev.on(
        "connection.update",
        ({ connection, lastDisconnect }) => {

          if (connection === "open") {
            this.statuses.set(id, {
              status: "connected",
              updatedAt: Date.now()
            });

            console.log(
              `[${config.botName}] Session connected.`
            );
          }

          if (connection === "close") {
            const code =
              lastDisconnect?.error?.output?.statusCode;

            const loggedOut =
              code === DisconnectReason.loggedOut;

            this.statuses.set(id, {
              status: loggedOut
                ? "logged_out"
                : "disconnected",
              updatedAt: Date.now()
            });

            this.sockets.delete(id);

            // No automatic reconnect loop.
            if (loggedOut) {
              setTimeout(() => {
                deleteSession(id);
              }, 1000).unref?.();
            }
          }
        }
      );

      sock.ev.on(
        "messages.upsert",
        async ({ messages, type }) => {

          if (
            type !== "notify" ||
            !handlers.onMessage
          ) return;

          for (const msg of messages || []) {
            if (!msg?.message || msg.key?.fromMe) {
              continue;
            }

            try {
              await handlers.onMessage(
                sock,
                msg,
                id
              );
            } catch (err) {
              console.error(
                `[session:${id}]`,
                err
              );
            }
          }
        }
      );

      return sock;
    })();

    this.starting.set(id, promise);

    try {
      return await promise;
    } finally {
      this.starting.delete(id);
    }
  }

  async requestPairingCode(
    sessionId,
    phoneNumber,
    handlers = {}
  ) {
    const id = sanitizeSessionId(sessionId);

    const phone = String(phoneNumber || "")
      .replace(/\D/g, "");

    if (!/^[1-9]\d{7,14}$/.test(phone)) {
      throw new Error("Invalid WhatsApp number.");
    }

    const sock = await this.createSession(
      id,
      handlers
    );

    await new Promise(resolve =>
      setTimeout(resolve, 1200)
    );

    if (
      this.statuses.get(id)?.status === "logged_out"
    ) {
      throw new Error("WhatsApp session is logged out.");
    }

    return await sock.requestPairingCode(phone);
  }

  async closeAll() {
    for (const [id, sock] of this.sockets) {
      try {
        sock.end(new Error("Server shutdown"));
      } catch (err) {}

      this.sockets.delete(id);
    }
  }
}

module.exports = {
  SessionManager,
  sanitizeSessionId,
  getSessionPath,
  listSessions,
  deleteSession
};
