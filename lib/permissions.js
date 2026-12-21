
const path = require("path");
const config = require("../config");
const modeStore = require("./modeStore");

function normalizePhone(input) {
  const raw = String(input || "")
    .split("@")[0]
    .split(":")[0];

  return raw.replace(/\D/g, "");
}

function getOwnerSet() {
  const owners = new Set();

  for (const number of config.ownerNumbers || []) {
    const clean = normalizePhone(number);
    if (clean) owners.add(clean);
  }

  const botNumber = normalizePhone(config.botNumber);
  if (botNumber) owners.add(botNumber);

  return owners;
}

function isOwner(senderJid, sock = null) {
  const sender = normalizePhone(senderJid);
  if (!sender) return false;

  if (getOwnerSet().has(sender)) return true;

  const botJid = sock?.user?.id || "";
  const botNumber = normalizePhone(botJid);

  return Boolean(botNumber && sender === botNumber);
}

function canExecuteCommand({
  senderJid,
  isFromMe = false,
  sock = null
} = {}) {
  // Never grant permission only because a message is marked fromMe.
  // The sender must match the configured owner or bot number.
  if (isOwner(senderJid, sock)) return true;

  const state = modeStore.getState();

  if (state.maintenance) return false;
  if (state.mode === "private") return false;

  return true;
}

function canExecuteOwnerCommand({
  senderJid,
  sock = null
} = {}) {
  return isOwner(senderJid, sock);
}

function isSafeWorkspaceFile(targetPath) {
  const root = path.resolve(process.cwd());
  const resolved = path.resolve(root, String(targetPath || ""));

  if (
    resolved === root ||
    !resolved.startsWith(root + path.sep)
  ) {
    return false;
  }

  const relative = path
    .relative(root, resolved)
    .replace(/\\/g, "/")
    .toLowerCase();

  const blocked = [
    ".env",
    "session/",
    "sessions/",
    "node_modules/",
    ".git/"
  ];

  if (
    blocked.some(
      item =>
        relative === item.replace(/\/$/, "") ||
        relative.startsWith(item)
    )
  ) {
    return false;
  }

  return true;
}

module.exports = {
  normalizePhone,
  getOwnerSet,
  isOwner,
  canExecuteCommand,
  canExecuteOwnerCommand,
  isSafeWorkspaceFile
};
