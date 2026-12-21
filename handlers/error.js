const fs = require("fs");
const path = require("path");

const logFile = path.join(__dirname, "../logs/bot.log");
const MAX_LOG_BYTES = 2 * 1024 * 1024;

function rotateIfNeeded(filePath) {
  try {
    if (!fs.existsSync(filePath)) return;
    const stat = fs.statSync(filePath);
    if (stat.size < MAX_LOG_BYTES) return;

    const backupPath = `${filePath}.old`;
    try {
      if (fs.existsSync(backupPath)) fs.unlinkSync(backupPath);
    } catch (_) {}
    fs.renameSync(filePath, backupPath);
  } catch (_) {}
}

function appendLog(line) {
  try {
    fs.mkdirSync(path.dirname(logFile), { recursive: true });
    rotateIfNeeded(logFile);
    fs.appendFileSync(logFile, `${new Date().toISOString()} ${line}\n`);
  } catch (_) {}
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
