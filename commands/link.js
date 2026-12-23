
const {
  loadStore,
  saveStore
} = require("../lib/groupGuard");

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
          { text: "Only group admins can change anti-link settings." },
          { quoted: msg }
        );
        return;
      }

      const action = String(ctx.argsText || "")
        .trim()
        .toLowerCase();

      const store = loadStore() || {};

      if (!store.antilink || typeof store.antilink !== "object") {
        store.antilink = {};
      }

      if (!store.antilinkWarnings || typeof store.antilinkWarnings !== "object") {
        store.antilinkWarnings = {};
      }

      if (!["on", "off", "status", "reset"].includes(action)) {
        const enabled = Boolean(store.antilink[jid]);

        await sock.sendMessage(
          jid,
          {
            text:
              `Anti-link: ${enabled ? "ON" : "OFF"}\n\n` +
              "Commands:\n" +
              ".link on - Enable protection\n" +
              ".link off - Disable protection\n" +
              ".link status - Check protection status\n" +
              ".link reset - Reset group warning records"
          },
          { quoted: msg }
        );
        return;
      }

      if (action === "on" && !permissions.botAdmin) {
        await sock.sendMessage(
          jid,
          { text: "Make SHAHZAD MD a group admin before enabling anti-link." },
          { quoted: msg }
        );
        return;
      }

      if (action === "status") {
        const enabled = Boolean(store.antilink[jid]);
        const records = store.antilinkWarnings[jid] || {};

        await sock.sendMessage(
          jid,
          {
            text:
              `Anti-link: ${enabled ? "ON" : "OFF"}\n` +
              `Warning records: ${Object.keys(records).length}\n` +
              "First violation: Delete link + warning\n" +
              "Second violation: Delete link + warning\n" +
              "Third violation: Delete link + remove member"
          },
          { quoted: msg }
        );
        return;
      }

      if (action === "reset") {
        store.antilinkWarnings[jid] = {};
        await saveStore(store);

        await sock.sendMessage(
          jid,
          { text: "Anti-link warning records have been reset." },
          { quoted: msg }
        );
        return;
      }

      if (action === "on" && !store.antilinkWarnings[jid]) {
        store.antilinkWarnings[jid] = {};
      }

      store.antilink[jid] = action === "on";

      await saveStore(store);

      await sock.sendMessage(
        jid,
        {
          text: action === "on"
            ? "Anti-link enabled. First and second violations receive warnings. The third violation results in removal."
            : "Anti-link disabled. Automatic link protection is now off."
        },
        { quoted: msg }
      );
    } catch (error) {
      console.error("[ANTILINK COMMAND ERROR]", error);

      await sock.sendMessage(
        jid,
        { text: "Unable to update anti-link settings. Check bot permissions." },
        { quoted: msg }
      ).catch(() => {});
    }
  }
};
