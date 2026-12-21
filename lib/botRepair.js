const fs = require("fs");
const path = require("path");
const vm = require("vm");
const config = require("../config");

const ROOT_DIR = path.resolve(config.rootDir || process.cwd());
const COMMANDS_DIR = path.join(ROOT_DIR, "commands");
const BACKUP_DIR = path.resolve(config.dataDir || "./database", "cmd_backups");

function ensureDirs() {
  fs.mkdirSync(COMMANDS_DIR, { recursive: true });
  fs.mkdirSync(BACKUP_DIR, { recursive: true });
}

function sanitizeCmdName(raw) {
  return String(raw || "")
    .toLowerCase()
    .replace(/^\.+/, "")
    .replace(/[^a-z0-9_-]/g, "");
}

function findCommandFile(cmdName) {
  const name = sanitizeCmdName(cmdName);
  if (!name) return null;

  const walk = (dir) => {
    if (!fs.existsSync(dir)) return null;
    for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
      const full = path.join(dir, entry.name);
      if (entry.isDirectory()) {
        const hit = walk(full);
        if (hit) return hit;
      } else if (entry.isFile() && entry.name.endsWith(".js")) {
        const base = entry.name.replace(/\.js$/i, "").toLowerCase();
        if (base === name) return full;
      }
    }
    return null;
  };

  return walk(COMMANDS_DIR);
}

function validateJsCode(code, filename = "cmd.js") {
  try {
    new vm.Script(String(code), { filename });
    return { ok: true };
  } catch (err) {
    return { ok: false, error: err?.message || "Syntax error" };
  }
}

function backupFile(filePath) {
  ensureDirs();
  if (!fs.existsSync(filePath)) return null;
  const stamp = Date.now();
  const base = path.basename(filePath);
  const dest = path.join(BACKUP_DIR, `${base}.${stamp}.bak`);
  fs.copyFileSync(filePath, dest);
  return dest;
}

function createOrUpdateCommand(cmdName, replyText, category = "custom") {
  ensureDirs();
  const name = sanitizeCmdName(cmdName);
  if (!name) throw new Error("درست کمانڈ نام دیں (مثلاً: test یا hello)۔");

  const target = findCommandFile(name) || path.join(COMMANDS_DIR, `${name}.js`);
  const safeReply = String(replyText || "OK").replace(/`/g, "\\`");

  const code = `module.exports = {
  name: "${name}",
  aliases: [],
  category: "${category}",
  description: "Live added/updated command",
  async execute(sock, msg, ctx = {}) {
    const jid = ctx?.jid || msg?.key?.remoteJid;
    if (!jid) return;
    await sock.sendMessage(jid, { text: \`${safeReply}\` }, { quoted: msg });
  }
};
`;

  const check = validateJsCode(code, `${name}.js`);
  if (!check.ok) throw new Error(`Syntax error: ${check.error}`);

  if (fs.existsSync(target)) backupFile(target);
  fs.writeFileSync(target, code, "utf8");
  return target;
}

function scanAndRepairCommands(registryMap = null) {
  ensureDirs();
  const report = { checked: 0, broken: [], duplicates: [], reloaded: 0 };
  const seenNames = new Map();

  const walk = (dir) => {
    for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
      const full = path.join(dir, entry.name);
      if (entry.isDirectory()) {
        walk(full);
      } else if (entry.isFile() && entry.name.endsWith(".js")) {
        report.checked++;
        const code = fs.readFileSync(full, "utf8");
        const check = validateJsCode(code, entry.name);
        if (!check.ok) {
          report.broken.push({ file: entry.name, error: check.error });
          continue;
        }

        try {
          delete require.cache[require.resolve(full)];
          const mod = require(full);
          const cmdName = String(mod?.name || entry.name.replace(/\.js$/i, "")).toLowerCase();

          if (seenNames.has(cmdName)) {
            report.duplicates.push({ name: cmdName, files: [seenNames.get(cmdName), full] });
          } else {
            seenNames.set(cmdName, full);
          }

          if (registryMap instanceof Map && mod && typeof mod.execute === "function") {
            registryMap.set(cmdName, mod);
            report.reloaded++;
          }
        } catch (err) {
          report.broken.push({ file: entry.name, error: err?.message || "Load failed" });
        }
      }
    }
  };

  walk(COMMANDS_DIR);
  return report;
}

module.exports = {
  COMMANDS_DIR,
  BACKUP_DIR,
  sanitizeCmdName,
  findCommandFile,
  validateJsCode,
  backupFile,
  createOrUpdateCommand,
  scanAndRepairCommands
};
