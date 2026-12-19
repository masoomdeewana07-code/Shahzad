const fs = require("fs");
const path = require("path");
const config = require("../config");

const modeFilePath = path.join(path.resolve(config.dbDir || "./db"), "runtime-mode.json");

function readMode(fallback = "public") {
  try {
    if (!fs.existsSync(modeFilePath)) return fallback;
    const raw = JSON.parse(fs.readFileSync(modeFilePath, "utf8"));
    return raw?.mode === "private" ? "private" : "public";
  } catch (_err) {
    return fallback;
  }
}

function writeMode(mode) {
  const normalized = mode === "private" ? "private" : "public";
  fs.mkdirSync(path.dirname(modeFilePath), { recursive: true });
  fs.writeFileSync(modeFilePath, JSON.stringify({ mode: normalized }, null, 2), "utf8");
  return normalized;
}

module.exports = { readMode, writeMode };
