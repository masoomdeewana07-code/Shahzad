require("dotenv").config();

const { startBot } = require("./main");
const { startHealthServer } = require("./health");
const { handleFatalError } = require("./handlers/error");
const config = require("./config");

startHealthServer(config.port || 8080);

process.on("uncaughtException", (err) => handleFatalError("uncaughtException", err));
process.on("unhandledRejection", (err) => handleFatalError("unhandledRejection", err));

startBot()
  .then(({ commands, runtime }) => {
    console.log(`SHAHZAD MD ready | Mode: ${runtime.mode} | Commands: ${commands.size}`);
  })
  .catch((err) => handleFatalError("startBot", err));
