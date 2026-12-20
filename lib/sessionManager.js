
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

const PAIRING_READY_TIMEOUT = 20000;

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

function waitForPairingReady(sock, sessionId, manager) {
  return new Promise((resolve, reject) => {
    let finished = false;

    const finish = (error) => {
      if (finished) return;
      finished = true;

      clearTimeout(timer);

      sock.ev.off("connection.update", onUpdate);

      if (error) reject(error);
      else resolve();
    };

    const onUpdate = ({ connection, qr }) => {
      if (connection === "connecting" || qr) {
        manager.connectionReady.set(sessionId, true);
        finish();
        return;
      }

      if (connection === "close") {
        finish(
          new Error("WhatsApp connection closed before pairing.")
        );
      }
    };

    const timer = setTimeout(() => {
      finish(
        new Error(
          "WhatsApp connection timed out. Please try again."
        )
      );
    }, PAIRING_READY_TIMEOUT);

    sock.ev.on("connection.update", onUpdate);

    // Connection event may have arrived before this listener.
    if (manager.connectionReady.get(sessionId)) {
      finish();
    }
  });
}

class SessionManager {
  constructor() {
    this.sockets = new Map();
    this.statuses = new Map();
    this.starting = new Map();
    this.connectionReady = new Map();
    this.pairingRequests = new Map();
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
          level: config.logLevel || "info"
        }),

        auth: state,

        printQRInTerminal: false,

        markOnlineOnConnect: false,

        syncFullHistory: false,

        connectTimeoutMs: 60000,

        defaultQueryTimeoutMs: 60000,

        keepAliveIntervalMs: 25000
      });

      this.sockets.set(id, sock);
      this.connectionReady.set(id, false);

      this.statuses.set(id, {
        status: "socket_created",
        updatedAt: Date.now()
      });

      sock.ev.on("creds.update", async () => {
        try {
          await saveCreds();
        } catch (err) {
          console.error(
            `[session:${id}] Credential save error:`,
            err.message
          );
        }
      });

      sock.ev.on(
        "connection.update",
        ({ connection, lastDisconnect, qr }) => {

          if (connection === "connecting" || qr) {
            this.connectionReady.set(id, true);

            this.statuses.set(id, {
              status: "connecting",
              updatedAt: Date.now()
            });
          }

          if (connection === "open") {
            this.statuses.set(id, {
              status: "connected",
              updatedAt: Date.now()
            });

            console.log(
              `[${config.botName}] WhatsApp connected: ${id}`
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
              disconnectCode: code || null,
              updatedAt: Date.now()
            });

            this.sockets.delete(id);
            this.connectionReady.delete(id);

            console.error(
              `[${config.botName}] Session closed: ${id}, code: ${code || "unknown"}`
            );

            // Do not erase credentials automatically.
            // This preserves the session for diagnosis.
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
                `[session:${id}] Message error:`,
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
      throw new Error(
        "Invalid number. Include country code without +."
      );
    }

    if (this.pairingRequests.has(id)) {
      throw new Error(
        "A pairing request is already active for this session."
      );
    }

    const request = (async () => {
      const sock = await this.createSession(
        id,
        handlers
      );

      if (sock.authState?.creds?.registered) {
        throw new Error(
          "This session is already registered. Use its saved login."
        );
      }

      await waitForPairingReady(
        sock,
        id,
        this
      );

      if (this.sockets.get(id) !== sock) {
        throw new Error(
          "WhatsApp connection was lost. Please try again."
        );
      }

      this.statuses.set(id, {
        status: "requesting_pairing_code",
        updatedAt: Date.now()
      });

      try {
        const code = await sock.requestPairingCode(phone);

        this.statuses.set(id, {
          status: "pairing_code_generated",
          updatedAt: Date.now()
        });

        console.log(
          `[${config.botName}] Pairing code generated for session ${id}`
        );

        return code;
      } catch (err) {
        this.statuses.set(id, {
          status: "pairing_failed",
          error: err.message,
          updatedAt: Date.now()
        });

        throw err;
      }
    })();

    this.pairingRequests.set(id, request);

    try {
      return await request;
    } finally {
      this.pairingRequests.delete(id);
    }
  }

  async closeAll() {
    for (const [id, sock] of this.sockets) {
      try {
        sock.end(
          new Error("Server shutdown")
        );
      } catch (err) {
        console.error(
          `[session:${id}] Shutdown error:`,
          err.message
        );
      }

      this.sockets.delete(id);
      this.connectionReady.delete(id);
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
