const fs = require("fs");
const path = require("path");
const config = require("./config");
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

function resolveDirs() {
  const sessionDir =
    config.sessionsDir || config.sessionDir || path.join(__dirname, "session");
  const dataDir =
    config.dataDir || config.databaseDir || path.join(__dirname, "database");
  const tempDir = config.tempDir || path.join(__dirname, "temp");

  return [sessionDir, dataDir, tempDir]
    .filter((d) => typeof d === "string" && d.trim().length > 0)
    .map((d) => path.resolve(__dirname, d));
}

function ensureBaseDirs() {
  const dirs = resolveDirs();
  for (const dir of dirs) {
    if (!fs.existsSync(dir)) {
      fs.mkdirSync(dir, { recursive: true });
    }
  }
  return dirs;
}

function buildCombinedCommands() {
  const loaded = loadCommands(path.join(__dirname, "commands"));
  const registry =
    typeof commandHandlerMod?.createCommandRegistry === "function"
      ? commandHandlerMod.createCommandRegistry()
      : null;

  const commandsMap = new Map();

  if (registry?.commands instanceof Map) {
    for (const [k, v] of registry.commands.entries()) {
      commandsMap.set(k, v);
    }
    for (const [alias, primary] of registry.aliases.entries()) {
      const cmd = registry.commands.get(primary);
      if (cmd && !commandsMap.has(alias)) {
        commandsMap.set(alias, cmd);
      }
    }
  }

  for (const [k, v] of loaded.commands.entries()) {
    commandsMap.set(k, v);
  }
  for (const [alias, primary] of loaded.aliases.entries()) {
    const cmd = loaded.commands.get(primary);
    if (cmd && !commandsMap.has(alias)) {
      commandsMap.set(alias, cmd);
    }
  }

  return {
    commandsMap,
    registry,
    loadedCount: loaded.primaryCount,
    totalPrimaryCount: registry?.count ?? loaded.primaryCount
  };
}

let cachedRuntime = null;

async function startBot() {
  if (cachedRuntime) return cachedRuntime;

  const [sessionsDir, , tempDir] = ensureBaseDirs();

  const state = modeStore.getState();
  const runtime = {
    mode: state.mode,
    prefix: state.prefix,
    sessionId: "default"
  };

  const { commandsMap, registry, totalPrimaryCount } = buildCombinedCommands();
  const sessionManager = new SessionManager({
    sessionsDir,
    tempDir
  });

  const handlers = {
    onConnected: (sessionId) => {
      console.log(`[BOT] ${config.botName || "SHAHZAD MD"} connected session: ${sessionId}`);
    },
    onLoggedOut: (sessionId) => {
      console.log(`[BOT] Session logged out & cleaned: ${sessionId}`);
    },
    onMessages: async (sessionId, sock, payload) => {
      const messages = payload?.messages || [];
      for (const msg of messages) {
        try {
          await handleMessage(
            sock,
            msg,
            registry || commandsMap,
            { ...runtime, sessionId },
            config
          );
        } catch (err) {
          console.error(`[MSG ERROR] ${sessionId}:`, err?.message || err);
        }
      }
    }
  };

  const restored = await sessionManager.restoreSavedSessions(handlers);
  console.log(
    `[MAIN] ${config.botName || "SHAHZAD MD"} ready | Commands: ${totalPrimaryCount} | Restored sessions: ${restored.length}`
  );

  cachedRuntime = {
    config,
    runtime,
    sessionManager,
    commands: commandsMap,
    registry,
    handlers
  };

  return cachedRuntime;
}

module.exports = {
  startBot,
  init: startBot,
  ensureBaseDirs,
  get sessionManager() {
    return cachedRuntime?.sessionManager || null;
  },
  get handlers() {
    return cachedRuntime?.handlers || {};
  }
};
