function extractTargetJid(msg, ctx = {}) {
  const ext = msg?.message?.extendedTextMessage?.contextInfo;
  const mentioned = ext?.mentionedJid?.[0];
  if (mentioned) return mentioned;

  if (ext?.participant) return ext.participant;

  const argJid = String((ctx?.args || [])[0] || "").replace(/\D+/g, "");
  if (argJid) return `${argJid}@s.whatsapp.net`;

  return ctx?.jid || msg?.key?.remoteJid;
}

module.exports = {
  name: "dp",
  aliases: ["pp", "profilepic", "getdp"],
  category: "tools",
  description: "Fetch profile picture of replied user, mentioned user, or chat",

  async execute(sock, msg, ctx = {}) {
    const jid = ctx?.jid || msg?.key?.remoteJid;
    if (!jid) return;

    const targetJid = extractTargetJid(msg, ctx);

    try {
      let picUrl = null;
      try {
        picUrl = await sock.profilePictureUrl(targetJid, "image");
      } catch {
        picUrl = await sock.profilePictureUrl(targetJid, "preview").catch(() => null);
      }

      if (!picUrl) {
        await sock.sendMessage(
          jid,
          { text: "اس نمبر/گروپ کی DP نہیں ملی (شاید پرائیویٹ ہے یا لگی نہیں)۔" },
          { quoted: msg }
        );
        return;
      }

      await sock.sendMessage(
        jid,
        {
          image: { url: picUrl },
          caption: `🖼️ *DP:* @${String(targetJid).split("@")[0]}`,
          mentions: targetJid.endsWith("@g.us") ? [] : [targetJid]
        },
        { quoted: msg }
      );
    } catch (err) {
      await sock.sendMessage(jid, { text: `⚠️ DP نکالنے میں مسئلہ آیا: ${err?.message || err}` }, { quoted: msg });
    }
  }
};
