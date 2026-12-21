const config = require("./config");
const { startHttpServer } = require("./server");
const { startBot, ensureBaseDirs } = require("./main");

async function bootstrap() {
  ensureBaseDirs(config);

  const stateRef = {
    runtime: { ready: false, mode: config.botMode, prefix: config.prefix, lastError: "Starting up" },
    sessionManager: null,
    handlers: null,
    commandCount: 0
  };

  await startHttpServer(stateRef);

  try {
    const bot = await startBot();
    stateRef.runtime = bot.runtime;
    stateRef.sessionManager = bot.sessionManager;
    stateRef.handlers = bot.handlers;
    stateRef.commandCount =
      bot.commands instanceof Map
        ? bot.commands.size
        : Number(bot.commands?.primaryCount || bot.commands?.count || 0);
    console.log(`[BOOT] Bot initialized. Commands: ${stateRef.commandCount}`);
  } catch (err) {
    stateRef.runtime = {
      ready: false,
      mode: config.botMode,
      prefix: config.prefix,
      lastError: err?.message || String(err)
    };
    console.error("[FATAL:startBot]", err);
  }
}

bootstrap();
