
const { loadStore, saveStore, normalizeId } = require("./groupGuard");

const LINK_REGEX =
  /(?:https?:\/\/|www\.|chat\.whatsapp\.com\/|whatsapp\.com\/channel\/|t\.me\/|discord\.gg\/)\S+/i;

const WARNING_TTL = 24 * 60 * 60 * 1000;

function hasLink(text = "") {
  return LINK_REGEX.test(String(text));
}

function sameUser(a, b) {
  return normalizeId(a) === normalizeId(b);
}

async function handleAntiLink(sock, msg, options = {}) {
  const groupJid = msg?.key?.remoteJid;
  const sender = msg?.key?.participant || options.senderJid || "";
  const text = String(options.text || "");

  if (!groupJid?.endsWith("@g.us") || !sender || !hasLink(text)) {
    return false;
  }

  if (msg?.key?.fromMe || options.isOwner) return false;

  try {
    const metadata = await sock.groupMetadata(groupJid);
    const participants = metadata?.participants || [];
    const botJid = sock?.user?.id || sock?.user?.lid || "";

    const bot = participants.find(p => sameUser(p.id, botJid));
    const member = participants.find(p => sameUser(p.id, sender));

    const botIsAdmin = Boolean(bot?.admin);
    const senderIsAdmin = Boolean(member?.admin);

    if (!botIsAdmin || senderIsAdmin) return false;

    const store = loadStore();
    if (!store.antilink?.[groupJid]) return false;

    // Delete the link message before warning/removal.
    try {
      await sock.sendMessage(groupJid, {
        delete: msg.key
      });
    } catch (error) {
      console.error("[ANTILINK DELETE ERROR]", error?.message || error);
    }

    const key = `${groupJid}:${normalizeId(sender)}`;
    const now = Date.now();
    const old = store.warnings[key];

    let count =
      old && now - Number(old.updatedAt || 0) <= WARNING_TTL
        ? Number(old.antiLinkCount || 0)
        : 0;

    count += 1;

    store.warnings[key] = {
      ...(old || {}),
      antiLinkCount: count,
      updatedAt: now
    };

    if (count < 3) {
      saveStore(store);

      await sock.sendMessage(groupJid, {
        text:
          `⚠️ @${normalizeId(sender)}\n` +
          `Links are not allowed in this group.\n` +
          `Warning ${count}/3. One more violation will result in removal.`,
        mentions: [sender]
      });
      return true;
    }

    // Persist the third strike before attempting removal.
    saveStore(store);

    await sock.sendMessage(groupJid, {
      text:
        `⛔ @${normalizeId(sender)} has reached 3/3 link warnings. ` +
        `The member will be removed.`,
      mentions: [sender]
    });

    try {
      await sock.groupParticipantsUpdate(groupJid, [sender], "remove");

      delete store.warnings[key];
      saveStore(store);
    } catch (error) {
      console.error("[ANTILINK REMOVE ERROR]", error?.message || error);

      await sock.sendMessage(groupJid, {
        text:
          "The member could not be removed. Please check that the bot is an admin " +
          "and has permission to remove members."
      });
    }

    return true;
  } catch (error) {
    console.error("[ANTILINK ERROR]", error?.stack || error);
    return false;
  }
}

module.exports = {
  hasLink,
  handleAntiLink
};
