const fs = require("fs");
const path = require("path");

const DB_DIR = path.resolve(require("../config").dbDir);

function getFilePath(name) {
  return path.join(DB_DIR, `${name}.json`);
}

function readDB(name, fallback = {}) {
  const file = getFilePath(name);
  if (!fs.existsSync(file)) {
    writeDB(name, fallback);
    return fallback;
  }
  const raw = fs.readFileSync(file, "utf8").trim();
  if (!raw) return fallback;
  return JSON.parse(raw);
}

function writeDB(name, data) {
  const file = getFilePath(name);
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, JSON.stringify(data, null, 2));
}

module.exports = { readDB, writeDB };
