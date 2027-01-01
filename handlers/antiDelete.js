const { readJson } = require("../lib/database");

const recentAlerts = new Map();
const ALERT_TTL_MS = 15000;

function isRevokeProtocol(message) {
  const protocol = message?.protocolMessage;
  if (!protocol) return false;

  const type = protocol.type;
  return type === 0 || String(type).toUpperCase() === "REVOKE";
}

function getRevokeInfo(item) {
  const update = item?.update || {};
  const message = update.message || update;
  if (!isRevokeProtocol(message)) return null;

  const protocol = message.protocolMessage;
  const originalKey = protocol?.key || item?.key || {};
  const groupJid = originalKey.remoteJid || item?.key?.remoteJid || "";

  if (!groupJid.endsWith("@g.us")) return null;

  const senderJid =
    originalKey.participant ||
    item?.key?.participant ||
    "";

  return { groupJid, senderJid };
}

async function handleAntiDeleteUpdate(sock, updates) {
  if (!sock?.sendMessage) return;

  const list = Array.isArray(updates) ? updates : [updates];

  for (const item of list) {
    const info = getRevokeInfo(item);
    if (!info) continue;

    const db = readJson("anti_delete", {});
    if (db[info.groupJid] !== true) continue;

    const key = `${info.groupJid}:${item?.key?.id || info.senderJid}`;
    const now = Date.now();
    const previous = recentAlerts.get(key);
    if (previous && now - previous < ALERT_TTL_MS) continue;

    recentAlerts.set(key, now);
    if (recentAlerts.size > 500) {
      for (const [savedKey, timestamp] of recentAlerts) {
        if (now - timestamp > ALERT_TTL_MS) recentAlerts.delete(savedKey);
      }
    }

    const number = String(info.senderJid || "")
      .split("@")[0]
      .split(":")[0]
      .replace(/\D/g, "");

    const text = number
      ? `🛡️ Anti-Delete Alert: A message from @${number} was deleted.`
      : "🛡️ Anti-Delete Alert: A group message was deleted.";

    try {
      await sock.sendMessage(info.groupJid, {
        text,
        ...(number ? { mentions: [info.senderJid] } : {})
      });
    } catch (error) {
      console.error("[ANTIDELETE ALERT ERROR]", error?.message || error);
    }
  }
}

module.exports = { handleAntiDeleteUpdate };
