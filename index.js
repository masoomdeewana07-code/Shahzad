const { startBot } = require("./main");
const { handleFatalError } = require("./handlers/error");

process.on("uncaughtException", (err) => handleFatalError("uncaughtException", err));
process.on("unhandledRejection", (err) => handleFatalError("unhandledRejection", err));

startBot()
  .then(({ commands, runtime }) => {
    console.log(`SHAHZAD MD ready | Mode: ${runtime.mode} | Commands: ${commands.size}`);
  })
  .catch((err) => handleFatalError("startBot", err));
