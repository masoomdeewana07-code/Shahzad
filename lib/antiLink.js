
const warnings = new Map();

const LINK_REGEX =
  /(?:https?:\/\/|www\.|chat\.whatsapp\.com\/|whatsapp\.com\/channel\/|t\.me\/|discord\.gg\/)\S+/i;

const WARNING_LIMIT = 2;
const WARNING_TTL = 24 * 60 * 60 * 1000;

function hasLink(text = "") {
  return LINK_REGEX.test(String(text));
}

function getMemberKey(groupJid, senderJid) {
  return `${groupJid}:${senderJid}`;
}

function cleanupWarnings() {
  const now = Date.now();

  for (const [key, entry] of warnings.entries()) {
    if (now - entry.time > WARNING_TTL) {
      warnings.delete(key);
    }
  }
}

async function handleAntiLink(sock, msg, options = {}) {
  const jid = msg?.key?.remoteJid;
  const sender =
    msg?.key?.participant ||
    options.senderJid ||
    "";

  if (!jid?.endsWith("@g.us") || !sender) {
    return false;
  }

  if (msg?.key?.fromMe || options.isOwner) {
    return false;
  }

  const text = String(options.text || "");
  if (!hasLink(text)) return false;

  cleanupWarnings();

  let botIsAdmin = false;
  let senderIsAdmin = false;

  try {
    const metadata = await sock.groupMetadata(jid);
    const participants = metadata?.participants || [];

    const botId = String(sock.user?.id || "").split(":")[0];
    const bot = participants.find(
      p => String(p.id || "").split(":")[0] === botId
    );

    const member = participants.find(
      p => String(p.id || "").split(":")[0] ===
        String(sender).split(":")[0]
    );

    botIsAdmin = Boolean(bot?.admin);
    senderIsAdmin = Boolean(member?.admin);
  } catch (error) {
    console.error("[ANTILINK] Group metadata error:", error.message);
    return false;
  }

  if (!botIsAdmin || senderIsAdmin) return false;

  const key = getMemberKey(jid, sender);
  const previous = warnings.get(key);
  const count = previous?.count || 0;

  if (count < WARNING_LIMIT - 1) {
    warnings.set(key, {
      count: count + 1,
      time: Date.now()
    });

    await sock.sendMessage(jid, {
      text:
        `⚠️ @${sender.split("@")[0]}\n` +
        `گروپ میں لنک بھیجنا منع ہے۔\n` +
        `یہ آپ کی پہلی وارننگ ہے۔ دوبارہ لنک بھیجنے پر آپ کو گروپ سے ریموو کیا جائے گا۔`,
      mentions: [sender]
    });

    return true;
  }

  try {
    await sock.sendMessage(jid, {
      text: `⛔ @${sender.split("@")[0]} کو بار بار لنک بھیجنے پر ریموو کیا جا رہا ہے۔`,
      mentions: [sender]
    });

    await sock.groupParticipantsUpdate(jid, [sender], "remove");
    warnings.delete(key);
    return true;
  } catch (error) {
    console.error("[ANTILINK] Remove error:", error.message);

    await sock.sendMessage(jid, {
      text: "⚠️ ممبر کو ریموو نہیں کیا جا سکا۔ بوٹ کے Admin اختیارات چیک کریں۔"
    });

    return true;
  }
}

module.exports = {
  hasLink,
  handleAntiLink
};
