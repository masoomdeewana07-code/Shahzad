const { loadStore } = require("./groupGuard");

function getScopeKey(sessionId, groupJid) {
  return `${String(sessionId || "default")}:${String(groupJid || "")}`;
}

function isRevokeUpdate(update) {
  const protocol = update?.update?.message?.protocolMessage;
  if (!protocol) return false;
  const type = protocol.type;
  return type === 0 || String(type).toUpperCase() === "REVOKE" ||
    String(type).toUpperCase() === "REVOKE_MESSAGE";
}

async function handleDeleteUpdate(sock, sessionId, update) {
  if (!isRevokeUpdate(update)) return false;

  const groupJid = update?.key?.remoteJid;
  if (!groupJid || !String(groupJid).endsWith("@g.us")) return false;

  const store = loadStore();
  const enabled = store.antiDelete?.[getScopeKey(sessionId, groupJid)] === true;
  if (!enabled) return false;

  // Deliberately do not retrieve, cache, copy, or forward deleted content.
  // Notify the group transparently that a revoke event was detected.
  await sock.sendMessage(groupJid, {
    text: "🛡️ SHAHZAD MD Anti-Delete: A message was deleted for everyone. The deleted content is not stored or recovered."
  }).catch(error => {
    console.error("[ANTI-DELETE NOTICE ERROR]", error?.message || error);
  });

  return true;
}

module.exports = {
  getScopeKey,
  isRevokeUpdate,
  handleDeleteUpdate
};
