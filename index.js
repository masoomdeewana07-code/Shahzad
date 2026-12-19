const { startBot } = require("./main");
const { handleFatalError } = require("./handlers/error");

process.on("uncaughtException", (err) => handleFatalError("uncaughtException", err));
process.on("unhandledRejection", (err) => handleFatalError("unhandledRejection", err));

startBot().catch((err) => handleFatalError("startBot", err));
