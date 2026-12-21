const config = require("./config");
const { startHttpServer } = require("./server");
const { startBot, ensureBaseDirs } = require("./main");

let commandHandler = null;
try {
  commandHandler = require("./lib/commandHandler");
} catch (_) {
  commandHandler = null;
}

let groupGuard = null;
try {
  groupGuard = require("./lib/groupGuard");
} catch (_) {
  groupGuard = null;
}

function resolveCommandCount(commands) {
  if (!commands) return 0;
  if (commands instanceof Map) return commands.size;
  if (commands.commands instanceof Map) return commands.commands.size;
  return Number(commands.primaryCount || commands.count || 0);
}

function attachGlobalGuards(stateRef) {
  if (process.__shahzadGuardsAttached) return;
  process.__shahzadGuardsAttached = true;

  process.on("unhandledRejection", (err) => {
    const msg = err?.message || String(err);
    console.error("[UNHANDLED REJECTION]", msg);
    if (stateRef?.runtime) stateRef.runtime.lastError = msg;
  });

  process.on("uncaughtException", (err) => {
    const msg = err?.message || String(err);
    console.error("[UNCAUGHT EXCEPTION]", msg);
    if (stateRef?.runtime) stateRef.runtime.lastError = msg;
  });
}

async function bootstrap() {
  ensureBaseDirs(config);

  const stateRef = {
    runtime: {
      ready: false,
      mode: config.botMode,
      prefix: config.prefix,
      lastError: "Starting up"
    },
    sessionManager: null,
    handlers: null,
    commands: null,
    commandHandler,
    groupGuard,
    commandCount: 0
  };

  attachGlobalGuards(stateRef);
  await startHttpServer(stateRef);

  try {
    const bot = await startBot();
    stateRef.runtime = bot.runtime || stateRef.runtime;
    stateRef.sessionManager = bot.sessionManager || null;
    stateRef.handlers = bot.handlers || null;
    stateRef.commands = bot.commands || null;
    stateRef.commandCount = resolveCommandCount(bot.commands);

    if (stateRef.runtime) {
      stateRef.runtime.ready = true;
      stateRef.runtime.lastError = null;
    }

    console.log(
      `[BOOT] Bot initialized. Commands: ${stateRef.commandCount} | Mode: ${stateRef.runtime?.mode || config.botMode}`
    );
  } catch (err) {
    const errMsg = err?.message || String(err);
    stateRef.runtime = {
      ready: false,
      mode: config.botMode,
      prefix: config.prefix,
      lastError: errMsg
    };
    console.error("[FATAL:startBot]", err);
  }
}

bootstrap();
