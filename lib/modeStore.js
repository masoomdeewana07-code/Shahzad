const fs = require("fs");
const path = require("path");

const dbDir = path.resolve(process.env.DB_DIR || "./database");
const modeFile = path.join(dbDir, "runtime-mode.json");

function normalizeMode(value, fallback = "public") {
  const v = String(value || "").trim().toLowerCase();
  if (v === "private") return "private";
  if (v === "public") return "public";
  return fallback === "private" ? "private" : "public";
}

function readMode(fallback = normalizeMode(process.env.BOT_MODE || process.env.DEFAULT_MODE, "public")) {
  try {
    if (!fs.existsSync(modeFile)) return fallback;
    const parsed = JSON.parse(fs.readFileSync(modeFile, "utf8"));
    return normalizeMode(parsed.mode, fallback);
  } catch {
    return fallback;
  }
}

function writeMode(mode) {
  const normalized = normalizeMode(mode, "public");
  fs.mkdirSync(dbDir, { recursive: true });
  const tmpFile = `${modeFile}.tmp`;
  fs.writeFileSync(tmpFile, JSON.stringify({ mode: normalized, updatedAt: new Date().toISOString() }, null, 2));
  fs.renameSync(tmpFile, modeFile);
  return normalized;
}

module.exports = { readMode, writeMode, normalizeMode };
