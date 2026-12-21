const fs = require("fs");
const path = require("path");

const DATA_DIR = path.join(process.cwd(), "database");
const MODE_FILE = path.join(DATA_DIR, "botMode.json");

function normalizeDigits(jid = "") {
  return String(jid || "")
    .split("@")[0]
    .split(":")[0]
    .replace(/\D+/g, "");
}

function getBotMode() {
  try {
    if (!fs.existsSync(MODE_FILE)) return "public";
    const data = JSON.parse(fs.readFileSync(MODE_FILE, "utf8"));
    return data?.mode === "private" ? "private" : "public";
  } catch {
    return "public";
  }
}

function setBotMode(mode) {
  const clean = mode === "private" ? "private" : "public";
  fs.mkdirSync(DATA_DIR, { recursive: true });
  fs.writeFileSync(MODE_FILE, JSON.stringify({ mode: clean, updatedAt: Date.now() }, null, 2));
  return clean;
}

function getOwnerNumbers() {
  const raw = [
    process.env.OWNER_NUMBER || "",
    process.env.OWNER_NUMBERS || "",
    process.env.BOT_OWNER || ""
  ].join(",");

  return raw
    .split(/[,\s]+/)
    .map((v) => v.replace(/\D+/g, ""))
    .filter(Boolean);
}

function isAuthorizedUser(sock, msg, ctx = {}) {
  if (msg?.key?.fromMe) return true;

  const senderCandidates = [
    ctx?.senderJid,
    ctx?.sender,
    msg?.key?.participant,
    msg?.participant,
    !msg?.key?.remoteJid?.endsWith("@g.us") ? msg?.key?.remoteJid : ""
  ].filter(Boolean);

  const selfCandidates = [
    sock?.user?.id,
    sock?.user?.lid
  ].filter(Boolean);

  const senderDigits = new Set(senderCandidates.map(normalizeDigits).filter(Boolean));
  const selfDigits = new Set(selfCandidates.map(normalizeDigits).filter(Boolean));

  for (const d of senderDigits) {
    if (selfDigits.has(d)) return true;
  }

  const owners = getOwnerNumbers();
  for (const owner of owners) {
    if (senderDigits.has(owner)) return true;
  }

  const senderStripped = new Set(senderCandidates.map((j) => String(j).split(":")[0]));
  const selfStripped = new Set(selfCandidates.map((j) => String(j).split(":")[0]));
  for (const j of senderStripped) {
    if (selfStripped.has(j)) return true;
  }

  return false;
}

module.exports = {
  getBotMode,
  setBotMode,
  getOwnerNumbers,
  isAuthorizedUser,
  normalizeDigits
};
