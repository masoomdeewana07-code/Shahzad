const config = require("../config");

function normalizeNumber(jid = "") {
  return String(jid).split("@")[0].split(":")[0].replace(/\D/g, "");
}

function senderNumbers(msg, sock) {
  const k = msg?.key || {};
  const raw = k.fromMe
    ? [sock?.user?.id]
    : [k.participant, k.participantPn, k.senderPn, k.remoteJid];
  return raw
    .filter((j) => j && !String(j).endsWith("@g.us") && !String(j).endsWith("@broadcast"))
    .map(normalizeNumber)
    .filter(Boolean);
}

// Owner = sender's normalized number is in OWNER_NUMBERS. fromMe alone is not enough.
function isOwner(msg, sock) {
  return senderNumbers(msg, sock).some((n) => config.ownerNumbers.includes(n));
}

async function isGroupAdmin(sock, groupJid, senderJid) {
  if (!groupJid.endsWith("@g.us")) return false;
  const meta = await sock.groupMetadata(groupJid);
  const participant = meta.participants.find((p) => p.id === senderJid);
  return participant?.admin === "admin" || participant?.admin === "superadmin";
}

module.exports = { normalizeNumber, isOwner, isGroupAdmin };
