
const {
  loadStore,
  saveStore
} = require("../lib/groupGuard");

const {
  getScopeKey
} = require("../lib/antiLink");

function normalizeId(value = "") {
  return String(value || "")
    .split(":")[0]
    .split("@")[0]
    .replace(/\D/g, "");
}

async function getGroupPermissions(sock, jid, sender) {
  const metadata = await sock.groupMetadata(jid);
  const senderId = normalizeId(sender);

  const botIds = [
    sock?.user?.id,
    sock?.user?.lid
  ].map(normalizeId).filter(Boolean);

  const participants = metadata?.participants || [];

  const senderAdmin =
    normalizeId(metadata?.owner || metadata?.subjectOwner || "") === senderId ||
    participants.some(p =>
      normalizeId(p.id) === senderId &&
      ["admin", "superadmin"].includes(p.admin)
    );

  const botAdmin = participants.some(p =>
    botIds.includes(normalizeId(p.id)) &&
    ["admin", "superadmin"].includes(p.admin)
  );

  return { senderAdmin, botAdmin };
}

module.exports = {
  name: "link",
  aliases: [],
  category: "group",
  groupOnly: true,
  description: "Configure automatic anti-link protection",

  async execute(sock, msg, ctx = {}) {
    const jid = ctx.jid || msg?.key?.remoteJid;
    if (!jid?.endsWith("@g.us")) return;

    const sender =
      ctx.senderJid ||
      msg?.key?.participant ||
      "";

    try {
      const permissions = await getGroupPermissions(
        sock,
        jid,
        sender
      );

      if (!permissions.senderAdmin) {
        await sock.sendMessage(
          jid,
          {
            text: "Only group admins can change anti-link settings."
          },
          { quoted: msg }
        );
        return;
      }

      const action = String(ctx.argsText || "")
        .trim()
        .toLowerCase();

      const store = loadStore();

      store.antilink ||= {};
      store.warnings ||= {};

      const scope = getScopeKey(ctx.sessionId, jid);
      const warningPrefix = `${scope}:`;

      // Anti-link is enabled by default unless explicitly disabled.
      const enabled = store.antilink[scope] !== false;

      if (!["on", "off", "status", "reset"].includes(action)) {
        const count = Object.keys(store.warnings)
          .filter(key => key.startsWith(warningPrefix))
          .length;

        await sock.sendMessage(
          jid,
          {
            text:
              `Anti-link: ${enabled ? "ON" : "OFF"}\n` +
              `Warning records: ${count}\n\n` +
              "Commands:\n" +
              ".link on - Enable protection\n" +
              ".link off - Disable protection\n" +
              ".link status - Check protection status\n" +
              ".link reset - Reset warning records"
          },
          { quoted: msg }
        );
        return;
      }

      if (action === "on" && !permissions.botAdmin) {
        await sock.sendMessage(
          jid,
          {
            text: "Make the bot a group admin before enabling anti-link."
          },
          { quoted: msg }
        );
        return;
      }

      if (action === "status") {
        const count = Object.keys(store.warnings)
          .filter(key => key.startsWith(warningPrefix))
          .length;

        await sock.sendMessage(
          jid,
          {
            text:
              `Anti-link: ${enabled ? "ON" : "OFF"}\n` +
              `Warning records: ${count}\n` +
              "First violation: Delete link + warning\n" +
              "Second violation: Delete link + warning\n" +
              "Third violation: Delete link + removal attempt"
          },
          { quoted: msg }
        );
        return;
      }

      if (action === "reset") {
        for (const key of Object.keys(store.warnings)) {
          if (key.startsWith(warningPrefix)) {
            delete store.warnings[key];
          }
        }

        await saveStore(store);

        await sock.sendMessage(
          jid,
          {
            text: "Anti-link warning records for this group have been reset."
          },
          { quoted: msg }
        );
        return;
      }

      store.antilink[scope] = action === "on";

      await saveStore(store);

      await sock.sendMessage(
        jid,
        {
          text: action === "on"
            ? "Anti-link enabled. Links from non-admin members will be deleted and warnings will be counted."
            : "Anti-link disabled. Automatic link protection is now off."
        },
        { quoted: msg }
      );
    } catch (error) {
      console.error("[ANTILINK COMMAND ERROR]", error);

      await sock.sendMessage(
        jid,
        {
          text: "Unable to update anti-link settings. Check bot and group admin permissions."
        },
        { quoted: msg }
      ).catch(() => {});
    }
  }
};
