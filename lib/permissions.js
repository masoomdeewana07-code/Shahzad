const path = require("path");
const config = require("../config");
const modeStore = require("./modeStore");

function normalizePhone(input) {
  const raw = String(input || "").split("@")[0].split(":")[0];
  return raw.replace(/\D/g, "");
}

function getOwnerSet() {
  const set = new Set();
  for (const num of config.ownerNumbers || []) {
    const clean = normalizePhone(num);
    if (clean) set.add(clean);
  }
  const botClean = normalizePhone(config.botNumber);
  if (botClean) set.add(botClean);
  return set;
}

function isOwner(senderJid, sock = null) {
  const senderDigits = normalizePhone(senderJid);
  if (!senderDigits) return false;

  const owners = getOwnerSet();
  if (owners.has(senderDigits)) return true;

  const botJid = sock?.user?.id || sock?.user?.lid || "";
  const botDigits = normalizePhone(botJid);
  if (botDigits && senderDigits === botDigits) return true;

  return false;
}

function canExecuteCommand({ senderJid, isFromMe = false, sock = null }) {
  if (isFromMe) return true;
  if (isOwner(senderJid, sock)) return true;

  const state = modeStore.getState();
  if (state.maintenance) return false;
  if (state.mode === "private") return false;

  return true;
}

function isSafeWorkspaceFile(targetPath) {
  const root = path.resolve(process.cwd());
  const resolved = path.resolve(root, String(targetPath || ""));
  if (!resolved.startsWith(root + path.sep)) return false;

  const rel = path.relative(root, resolved).replace(/\\/g, "/").toLowerCase();
  const blockedPrefixes = [".env", "session/", "sessions/", "node_modules/", ".git/"];
  if (rel === ".env" || blockedPrefixes.some((p) => rel.startsWith(p))) {
    return false;
  }
  return true;
}

module.exports = {
  normalizePhone,
  getOwnerSet,
  isOwner,
  canExecuteCommand,
  isSafeWorkspaceFile
};
