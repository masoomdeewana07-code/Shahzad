const config = require("../config");

function normalizeNumber(jid = "") {
  return jid.split("@")[0].split(":")[0];
}

function isOwner(senderJid = "") {
  const num = normalizeNumber(senderJid);
  return config.ownerNumbers.includes(num);
}

async function isGroupAdmin(sock, groupJid, senderJid) {
  if (!groupJid.endsWith("@g.us")) return false;
  const meta = await sock.groupMetadata(groupJid);
  const participant = meta.participants.find((p) => p.id === senderJid);
  return participant?.admin === "admin" || participant?.admin === "superadmin";
}

module.exports = { normalizeNumber, isOwner, isGroupAdmin };
