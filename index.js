
const fs = require("fs");
const path = require("path");
const config = require("./config");
const modeStore = require("./lib/modeStore");
const { handleGroupUpdate } = require("./handlers/group");
const {
  SessionManager,
  sanitizeSessionId,
  normalizePhone
} = require("./lib/sessionManager");

const { startHttpServer } = require("./server");

function safeRequire(relPath) {
  try {
    return require(relPath);
  } catch (err) {
    if (err?.code === "MODULE_NOT_FOUND") return null;
    throw err;
  }
}

const messageHandlerMod =
  safeRequire("./handlers/message") ||
  safeRequire("./handler") ||
  safeRequire("./lib/commandHandler");

function loadCommandsFallback(commandsDir) {
  const map = new Map();
  if (!fs.existsSync(commandsDir)) return map;

  const walk = (dir) => {
    for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
      const full = path.join(dir, entry.name);

      if (entry.isDirectory()) {
        if (entry.name === "node_modules" || entry.name.startsWith(".")) continue;
        walk(full);
      } else if (
        entry.isFile() &&
        entry.name.endsWith(".js") &&
        !entry.name.startsWith("_")
      ) {
        try {
          delete require.cache[require.resolve(full)];
          const mod = require(full);
          const cmd = mod?.default || mod;

          if (cmd?.name && typeof cmd.execute === "function") {
            const key = String(cmd.name).trim().toLowerCase();
            if (!map.has(key)) map.set(key, cmd);

            for (const alias of Array.isArray(cmd.aliases) ? cmd.aliases : []) {
              const aKey = String(alias || "").trim().toLowerCase();
              if (aKey && !map.has(aKey)) map.set(aKey, cmd);
            }
          }
        } catch (err) {
          console.warn(`[CMD SKIP] ${full}:`, err?.message || err);
        }
      }
    }
  };

  walk(commandsDir);
  return map;
}

function resolveCommandLoader() {
  const candidates = [
    "./lib/commandHandler",
    "./loadCommands",
    "./handlers/commands",
    "./handlers/command"
  ];

  for (const rel of candidates) {
    const mod = safeRequire(rel);
    if (!mod) continue;

    if (typeof mod.loadCommands === "function") return mod.loadCommands;
    if (typeof mod === "function") return mod;

    if (typeof mod.createCommandRegistry === "function") {
      return () => mod.createCommandRegistry();
    }
  }

  return loadCommandsFallback;
}

async function dispatchIncomingMessage(sock, msg, commands, runtimeCtx, cfg) {
  if (typeof messageHandlerMod?.handleMessage === "function") {
    return messageHandlerMod.handleMessage(sock, msg, commands, runtimeCtx, cfg);
  }

  if (typeof messageHandlerMod?.executeMessage === "function") {
    return messageHandlerMod.executeMessage(sock, msg, {
      ...runtimeCtx,
      commands,
      registry: commands,
      config: cfg
    });
  }

  return false;
}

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

    const modeState =
      typeof modeStore.getState === "function"
        ? modeStore.getState()
        : { mode: config.botMode, prefix: config.prefix };

    const commandsDir = path.resolve(__dirname, "commands");
    const loadCommands = resolveCommandLoader();
    const commands = loadCommands(commandsDir);

    const sessionManager =
      options.sessionManager ||
      new SessionManager({
        sessionsDir: dirs.sessionsDir,
        dataDir: dirs.dataDir,
        tempDir: dirs.tempDir,
        maxSessions: config.maxSessions,
        pairingCodeTtlSeconds: config.pairingCodeTtlSeconds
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
      onConnected: (sessionId, sock) => {
        console.log(`[BOT] Session connected: ${sessionId}`);

        if (sock?.ev && !sock.__shahzadGroupEventsAttached) {
          sock.__shahzadGroupEventsAttached = true;

          sock.ev.on("group-participants.update", async (update) => {
            try {
              await handleGroupUpdate(sock, update);
            } catch (err) {
              console.error("[GROUP UPDATE ERROR]", err?.message || err);
            }
          });
        }
      },

      onLoggedOut: async (sessionId) => {
        console.log(`[BOT] Session logged out: ${sessionId}`);

        if (typeof sessionManager.closeSession === "function") {
          await sessionManager.closeSession(sessionId, true).catch(() => {});
        }
      },

      onMessages: async (sessionId, sock, payload) => {
        const list = Array.isArray(payload?.messages) ? payload.messages : [];

        for (const msg of list) {
          try {
            await dispatchIncomingMessage(
              sock,
              msg,
              commands,
              { ...runtime, sessionId },
              config
            );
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

    cachedRuntime = {
      runtime,
      sessionManager,
      commands,
      handlers,
      config,
      dirs
    };

    return cachedRuntime;
  })();

  try {
    return await bootPromise;
  } finally {
    bootPromise = null;
  }
}

async function main() {
  const stateRef = {
    runtime: {
      ready: false,
      lastError: null,
      mode: config.botMode,
      prefix: config.prefix
    },
    sessionManager: null,
    handlers: null,
    commandCount: 0
  };

  // Start the website first, even while WhatsApp is starting.
  await startHttpServer(stateRef);

  console.log("[MAIN] Website server started.");

  try {
    const bot = await startBot();

    stateRef.runtime = bot.runtime;
    stateRef.sessionManager = bot.sessionManager;
    stateRef.handlers = bot.handlers;
    stateRef.commandCount = bot.commands?.size || 0;

    console.log("[MAIN] SHAHZAD MD startup completed.");
    console.log(`[MAIN] Commands loaded: ${stateRef.commandCount}`);
  } catch (err) {
    stateRef.runtime.ready = false;
    stateRef.runtime.lastError = err?.message || String(err);

    console.error("[MAIN] Bot startup failed:", stateRef.runtime.lastError);
    console.log("[MAIN] Website remains available.");
  }
}

module.exports = {
  startBot,
  ensureBaseDirs,
  sanitizeSessionId,
  normalizePhone,
  getRuntime: () => cachedRuntime
};

if (require.main === module) {
  main().catch((err) => {
    console.error("[FATAL STARTUP ERROR]", err?.stack || err);
    process.exitCode = 1;
  });
}
