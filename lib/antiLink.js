
const {
  loadStore,
  saveStore,
  normalizeId
} = require("./groupGuard");

const LINK_REGEX =
  /(?:https?:\/\/|www\.|(?:chat\.)?whatsapp\.com\/|wa\.me\/|t\.me\/|telegram\.me\/|discord\.gg\/|discord\.com\/invite\/)\S+/i;

const WARNING_TTL = 24 * 60 * 60 * 1000;

function hasLink(text = "") {
  return LINK_REGEX.test(String(text));
}

function sameUser(a, b) {
  return normalizeId(a) === normalizeId(b);
}

function getScopeKey(sessionId, groupJid) {
  const sid = String(sessionId || "default")
    .replace(/[^a-zA-Z0-9_-]/g, "")
    .slice(0, 64) || "default";

  return `${sid}:${groupJid}`;
}

async function handleAntiLink(sock, msg, options = {}) {
  const groupJid = msg?.key?.remoteJid;
  const sender = msg?.key?.participant || options.senderJid || "";
  const text = String(options.text || "");

  if (
    !groupJid?.endsWith("@g.us") ||
    !sender ||
    !hasLink(text)
  ) {
    return false;
  }

  if (msg?.key?.fromMe || options.isOwner) {
    return false;
  }

  try {
    const metadata = await sock.groupMetadata(groupJid);
    const participants = metadata?.participants || [];

    const botIds = [
      sock?.user?.id,
      sock?.user?.lid
    ].filter(Boolean);

    const bot = participants.find(p =>
      botIds.some(id => sameUser(p.id, id))
    );

    const member = participants.find(p =>
      sameUser(p.id, sender)
    );

    // The bot must be a group admin to moderate links.
    if (!bot?.admin) {
      return false;
    }

    // Group admins are exempt from link moderation.
    if (!member || member.admin) {
      return false;
    }

    const store = loadStore();

    if (!store.antilink) store.antilink = {};
    if (!store.warnings) store.warnings = {};

    const scope = getScopeKey(options.sessionId, groupJid);

    // Anti-link is ON by default.
    // It is disabled only when explicitly set to false.
    if (store.antilink[scope] === false) {
      return false;
    }

    try {
      await sock.sendMessage(groupJid, {
        delete: msg.key
      });
    } catch (error) {
      console.error(
        "[ANTILINK DELETE ERROR]",
        error?.message || error
      );

      return true;
    }

    const warningKey = `${scope}:${normalizeId(sender)}`;
    const now = Date.now();
    const old = store.warnings[warningKey];

    let count =
      old && now - Number(old.updatedAt || 0) <= WARNING_TTL
        ? Number(old.antiLinkCount || 0)
        : 0;

    count += 1;

    store.warnings[warningKey] = {
      antiLinkCount: count,
      updatedAt: now
    };

    saveStore(store);

    if (count < 3) {
      await sock.sendMessage(groupJid, {
        text:
          `⚠️ @${normalizeId(sender)}\n` +
          "Links are not allowed in this group.\n" +
          `Warning ${count}/3. The third violation may result in removal.`,
        mentions: [sender]
      });

      return true;
    }

    await sock.sendMessage(groupJid, {
      text:
        `⛔ @${normalizeId(sender)} has reached 3/3 link warnings. ` +
        "The bot will try to remove this member.",
      mentions: [sender]
    });

    try {
      await sock.groupParticipantsUpdate(
        groupJid,
        [sender],
        "remove"
      );

      delete store.warnings[warningKey];
      saveStore(store);
    } catch (error) {
      console.error(
        "[ANTILINK REMOVE ERROR]",
        error?.message || error
      );

      await sock.sendMessage(groupJid, {
        text:
          "The member could not be removed. Check that the bot is a group admin and has permission to remove members."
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
  handleAntiLink,
  getScopeKey
};
