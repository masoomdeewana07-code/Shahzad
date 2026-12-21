const fs = require("fs");
const path = require("path");
const config = require("./config");
const modeStore = require("./lib/modeStore");
const { SessionManager, sanitizeSessionId, normalizePhone } = require("./lib/sessionManager");
const { loadCommands } = require("./handlers/commands");
const { handleMessage } = require("./handlers/message");

function ensureBaseDirs(cfg = config) {
  const dirs = {
    sessionsDir: cfg.sessionsDir || path.resolve(__dirname, "session"),
    dataDir: cfg.dataDir || path.resolve(__dirname, "database"),
    tempDir: cfg.tempDir || path.resolve(__dirname, "temp"),
    publicDir: cfg.publicDir || path.resolve(__dirname, "web/public")
  };

  for (const dir of Object.values(dirs)) {
    if (typeof dir === "string" && dir.length > 0) {
      fs.mkdirSync(dir, { recursive: true });
    }
  }
  return dirs;
}

let cachedRuntime = null;
let bootPromise = null;

async function startBot(options = {}) {
  if (cachedRuntime) return cachedRuntime;
  if (bootPromise) return bootPromise;

  bootPromise = (async () => {
    const dirs = ensureBaseDirs(config);
    const modeState = typeof modeStore.getState === "function" ? modeStore.getState() : { mode: config.botMode, prefix: config.prefix };

    const commandsDir = path.resolve(__dirname, "commands");
    const commands = typeof loadCommands === "function" ? loadCommands(commandsDir) : new Map();

    const sessionManager =
      options.sessionManager ||
      new SessionManager({
        sessionsDir: dirs.sessionsDir,
        dataDir: dirs.dataDir,
        tempDir: dirs.tempDir,
        maxSessions: config.maxSessions,
        secret: config.sessionIdSecret
      });

    const runtime = {
      startedAt: Date.now(),
      ready: false,
      lastError: null,
      mode: modeState.mode || config.botMode,
      prefix: modeState.prefix || config.prefix,
      botName: config.botName
    };

    const handlers = {
      onConnected: (sessionId) => {
        console.log(`[BOT] Session connected: ${sessionId}`);
      },
      onLoggedOut: async (sessionId) => {
        console.log(`[BOT] Session logged out: ${sessionId}`);
        if (typeof sessionManager.closeSession === "function") {
          await sessionManager.closeSession(sessionId, { removeAuth: true }).catch(() => {});
        }
      },
      onMessages: async (sessionId, sock, payload) => {
        const list = Array.isArray(payload?.messages) ? payload.messages : [];
        for (const msg of list) {
          try {
            await handleMessage(sock, msg, commands, { ...runtime, sessionId }, config);
          } catch (err) {
            console.error(`[MSG ERROR] ${sessionId}:`, err?.message || err);
          }
        }
      }
    };

    try {
      if (typeof sessionManager.restoreSavedSessions === "function") {
        await sessionManager.restoreSavedSessions(handlers);
      }
      runtime.ready = true;
      runtime.lastError = null;
    } catch (err) {
      runtime.ready = false;
      runtime.lastError = err?.message || String(err);
      console.error("[MAIN] Session restore failed:", runtime.lastError);
    }

    cachedRuntime = { runtime, sessionManager, commands, handlers, config, dirs };
    return cachedRuntime;
  })();

  try {
    return await bootPromise;
  } finally {
    bootPromise = null;
  }
}

module.exports = {
  startBot,
  ensureBaseDirs,
  sanitizeSessionId,
  normalizePhone,
  getRuntime: () => cachedRuntime
};
