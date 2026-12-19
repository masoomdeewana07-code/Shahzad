const { startBot } = require("./main");
const { startHealthServer } = require("./health");
const { handleFatalError } = require("./handlers/error");

startHealthServer();

process.on("uncaughtException", (err) => handleFatalError("uncaughtException", err));
process.on("unhandledRejection", (err) => handleFatalError("unhandledRejection", err));

startBot()
  .then(({ commands, runtime }) => {
    console.log(`SHAHZAD MD ready | Mode: ${runtime.mode} | Commands: ${commands.size}`);
  })
  .catch((err) => handleFatalError("startBot", err));
