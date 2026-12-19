const fs = require("fs");
const path = require("path");

const logFile = path.join(__dirname, "../logs/bot.log");

function appendLog(line) {
  fs.mkdirSync(path.dirname(logFile), { recursive: true });
  fs.appendFileSync(logFile, `${new Date().toISOString()} ${line}\n`);
}

function handleSocketError(context, err) {
  const msg = err?.stack || err?.message || String(err);
  console.error(`[${context}]`, msg);
  appendLog(`[${context}] ${msg}`);
}

function handleFatalError(context, err) {
  handleSocketError(`FATAL:${context}`, err);
}

module.exports = { handleSocketError, handleFatalError };
