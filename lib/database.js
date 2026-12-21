const fs = require("fs");
const path = require("path");
const config = require("../config");

function ensureDir(dirPath) {
  if (!fs.existsSync(dirPath)) {
    fs.mkdirSync(dirPath, { recursive: true });
  }
}

function safeFileName(name) {
  const clean = String(name || "")
    .replace(/[^a-zA-Z0-9._-]/g, "_")
    .replace(/\.{2,}/g, "_");
  if (!clean) throw new Error("Invalid database file name");
  return clean;
}

function resolveDbPath(name) {
  ensureDir(config.dataDir);
  const fileName = safeFileName(name);
  const fullName = fileName.endsWith(".json") ? fileName : `${fileName}.json`;
  const resolved = path.resolve(config.dataDir, fullName);
  if (!resolved.startsWith(config.dataDir + path.sep)) {
    throw new Error("Database path traversal blocked");
  }
  return resolved;
}

function readJson(name, fallback = {}) {
  const filePath = resolveDbPath(name);
  if (!fs.existsSync(filePath)) {
    writeJson(name, fallback);
    return structuredCloneSafe(fallback);
  }

  try {
    const raw = fs.readFileSync(filePath, "utf8");
    if (!raw.trim()) return structuredCloneSafe(fallback);
    return JSON.parse(raw);
  } catch (err) {
    const backupPath = `${filePath}.corrupt.${Date.now()}.bak`;
    try {
      fs.renameSync(filePath, backupPath);
    } catch (_) {}
    console.warn(`[DB] Recovered corrupt file ${path.basename(filePath)} -> ${path.basename(backupPath)}`);
    const recovered = structuredCloneSafe(fallback);
    writeJson(name, recovered);
    return recovered;
  }
}

function writeJson(name, data) {
  const filePath = resolveDbPath(name);
  const tempPath = `${filePath}.tmp.${process.pid}.${Date.now()}`;
  const payload = JSON.stringify(data, null, 2);

  fs.writeFileSync(tempPath, payload, "utf8");
  fs.renameSync(tempPath, filePath);
  return true;
}

function updateJson(name, fallback, updater) {
  const current = readJson(name, fallback);
  const next = typeof updater === "function" ? updater(current) : current;
  const finalData = next === undefined ? current : next;
  writeJson(name, finalData);
  return finalData;
}

function structuredCloneSafe(value) {
  if (typeof structuredClone === "function") {
    return structuredClone(value);
  }
  return JSON.parse(JSON.stringify(value));
}

module.exports = {
  ensureDir,
  resolveDbPath,
  readJson,
  writeJson,
  updateJson
};
