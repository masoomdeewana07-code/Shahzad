const fs = require("fs");
const path = require("path");
const baseConfig = require("./config");
const modeStore = require("./lib/modeStore");
const { SessionManager } = require("./lib/sessionManager");
const { loadCommands } = require("./handlers/commands");
const { handleMessage } = require("./handlers/message");

let commandHandlerMod = null;
try {
  commandHandlerMod = require("./handlers/command");
} catch (_) {
  commandHandlerMod = null;
}

function toSafeAbsPath(value, fallbackRelative) {
  const raw =
    typeof value === "string" && value.trim().length > 0
      ? value.trim()
      : fallbackRelative;
  return path.isAbsolute(raw) ? path.normalize(raw) : path.resolve(__dirname, raw);
}

function resolveDirs(cfg = baseConfig) {
  const c = cfg && typeof cfg === "object" ? cfg : {};
  const sessionDir = toSafeAbsPath(
    c.sessionsDir ?? c.sessionDir ?? process.env.SESSION_DIR,
    "./session"
  );
  const dataDir = toSafeAbsPath(
    c.dataDir ?? c.databaseDir ?? process.env.DATA_DIR,
    "./database"
  );
  const tempDir = toSafeAbsPath(
    c.tempDir ?? process.env.TEMP_DIR,
    "./temp"
  );

  return { sessionDir, dataDir, tempDir };
}

function ensureBaseDirs(cfg = baseConfig) {
  const dirs = resolveDirs(cfg);
  const list = [dirs.sessionDir, dirs.dataDir, dirs.tempDir];

  for (const dir of list) {
    if (typeof dir !== "string" || !dir) continue;
    if (!fs.existsSync(dir)) {
      fs.mkdirSync(dir, { recursive: true });
    }
  }

  return dirs;
}

function buildCombinedCommands() {
  const commandsDir = path.resolve(__dirname, "commands");
  const loaded = loadCommands(commandsDir);
  const registry =
    typeof commandHandlerMod?.createCommandRegistry === "function"
      ? commandHandlerMod.createCommandRegistry()
      : null;

  const commandsMap = new Map();

  if (registry?.commands instanceof Map) {
    for (const [k, v] of registry.commands.entries()) {
      commandsMap.set(k, v);
    }
    if (registry.aliases instanceof Map) {
      for (const [alias, primary] of registry.aliases.entries()) {
        const cmd = registry.commands.get(primary);
        if (cmd && !commandsMap.has(alias)) {
          commandsMap.set(alias, cmd);
        }
      }
    }
  }

  if (loaded?.commands instanceof Map) {
    for (const [k, v] of loaded.commands.entries()) {
      commandsMap.set(k, v);
    }
    if (loaded.aliases instanceof Map) {
      for (const [alias, primary] of loaded.aliases.entries()) {
        const cmd = loaded.commands.get(primary);
        if (cmd && !commandsMap.has(alias)) {
          commandsMap.set(alias, cmd);
        }
      }
    }
  }

  const totalPrimaryCount =
    typeof registry?.count === "number"
      ? registry.count
      : loaded?.primaryCount || commandsMap.size;

  return {
    commandsMap,
    registry,
    loadedCount: loaded?.primaryCount || 0,
    totalPrimaryCount
  };
}

let cachedRuntime = null;
let bootPromise = null;

async function startBot() {
  if (cachedRuntime) return cachedRuntime;
  if (bootPromise) return bootPromise;

  bootPromise = (async () => {
    const dirs = ensureBaseDirs(baseConfig);

    const state =
      typeof modeStore?.getState === "function"
        ? modeStore.getState()
        : { mode: "public", prefix: "." };

    const runtime = {
      mode: state.mode || baseConfig.botMode || baseConfig.mode || "public",
      prefix: state.prefix || baseConfig.prefix || ".",
      sessionId: "default",
      dirs
    };

    const { commandsMap, registry, totalPrimaryCount } = buildCombinedCommands();

    const sessionManager = new SessionManager({
      sessionsDir: dirs.sessionDir,
      dataDir: dirs.dataDir,
      tempDir: dirs.tempDir
    });

    const handlers = {
      onConnected: (sessionId) => {
        console.log(`[BOT] ${baseConfig.botName || "SHAHZAD MD"} connected session: ${sessionId}`);
      },
      onLoggedOut: (sessionId) => {
        console.log(`[BOT] Session logged out & cleaned: ${sessionId}`);
      },
      onMessages: async (sessionId, sock, payload) => {
        const messages = Array.isArray(payload?.messages) ? payload.messages : [];
        for (const msg of messages) {
          try {
            await handleMessage(
              sock,
              msg,
              registry || commandsMap,
              { ...runtime, sessionId },
              baseConfig
            );
          } catch (err) {
            console.error(`[MSG ERROR] ${sessionId}:`, err?.message || err);
          }
        }
      }
    };

    let restored = [];
    if (typeof sessionManager.restoreSavedSessions === "function") {
      restored = await sessionManager.restoreSavedSessions(handlers);
    }

    console.log(
      `[MAIN] ${baseConfig.botName || "SHAHZAD MD"} ready | Commands: ${totalPrimaryCount} | Restored sessions: ${Array.isArray(restored) ? restored.length : 0}`
    );

    cachedRuntime = {
      config: baseConfig,
      runtime,
      sessionManager,
      commands: commandsMap,
      registry,
      handlers,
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

module.exports = {
  startBot,
  init: startBot,
  ensureBaseDirs,
  resolveDirs,
  get sessionManager() {
    return cachedRuntime?.sessionManager || null;
  },
  get handlers() {
    return cachedRuntime?.handlers || {};
  }
};
