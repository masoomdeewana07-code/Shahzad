const warnings = new Map();

module.exports = {
  name: "rules",
  aliases: ["invitelink", "warn"],
  category: "group",
  description: "Group rules, invite link, and session warning counter",

  async execute(sock, msg, ctx) {
    const jid = ctx?.jid || msg?.key?.remoteJid;
    if (!jid) return;

    const cmd = String(ctx?.commandName || "rules").toLowerCase();
    const isGroup = jid.endsWith("@g.us");

    if (cmd === "rules") {
      const rulesText =
        process.env.GROUP_RULES ||
        [
          "📜 *GROUP RULES*",
          "1. Spam aur unnecessary links mana hain.",
          "2. Sab members ki respect karein.",
          "3. Commands ka sahi use karein."
        ].join("\n");
      await sock.sendMessage(jid, { text: rulesText }, { quoted: msg });
      return;
    }

    if (cmd === "invitelink") {
      if (!isGroup) {
        await sock.sendMessage(jid, { text: "Yeh command sirf group mein kaam karti hai." }, { quoted: msg });
        return;
      }
      try {
        const code = await sock.groupInviteCode(jid);
        await sock.sendMessage(
          jid,
          { text: `🔗 *Group Link:* https://chat.whatsapp.com/${code}` },
          { quoted: msg }
        );
      } catch (err) {
        await sock.sendMessage(
          jid,
          { text: `Link nahi nikal saka (bot ko admin banayein): ${err.message}` },
          { quoted: msg }
        );
      }
      return;
    }

    if (!isGroup) {
      await sock.sendMessage(jid, { text: "Warn sirf group mein kaam karta hai." }, { quoted: msg });
      return;
    }

    const mentioned =
      msg?.message?.extendedTextMessage?.contextInfo?.mentionedJid?.[0] ||
      msg?.message?.extendedTextMessage?.contextInfo?.participant;

    if (!mentioned) {
      await sock.sendMessage(jid, { text: "Jis member ko warn dena hai usay mention ya reply karein." }, { quoted: msg });
      return;
    }

    const key = `${jid}:${mentioned}`;
    const count = (warnings.get(key) || 0) + 1;
    warnings.set(key, count);

    await sock.sendMessage(
      jid,
      {
        text: `⚠️ @${mentioned.split("@")[0]} ko warning mili (*${count}/3*).`,
        mentions: [mentioned]
      },
      { quoted: msg }
    );
  }
};
