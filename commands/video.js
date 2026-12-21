
const { fetchMediaFromApi } = require("../lib/mediaDownloader");

module.exports = {
  name: "video",
  aliases: [],
  category: "media",
  description: "Download and send video songs",

  async execute(sock, msg, ctx = {}) {
    const jid = ctx.jid || msg?.key?.remoteJid;
    if (!jid) return;

    const query = String(
      ctx.argsText || (ctx.args || []).join(" ") || ""
    ).trim();

    if (!query) {
      await sock.sendMessage(
        jid,
        {
          text:
            "🎬 ویڈیو گانا منگوانے کا طریقہ:\n\n" +
            "مثال: `.video Arijit Singh song`"
        },
        { quoted: msg }
      );
      return;
    }

    try {
      await sock.sendMessage(
        jid,
        { text: "🎬 ویڈیو گانا تلاش کیا جا رہا ہے، انتظار کریں..." },
        { quoted: msg }
      );

      const result = await fetchMediaFromApi(query, "video");

      if (!result?.buffer || !result.buffer.length) {
        throw new Error("ویڈیو فائل نہیں ملی۔");
      }

      await sock.sendMessage(
        jid,
        {
          video: result.buffer,
          mimetype: result.mimetype || "video/mp4",
          caption: result.title || query
        },
        { quoted: msg }
      );

    } catch (err) {
      console.error("[VIDEO ERROR]", err);

      await sock.sendMessage(
        jid,
        {
          text: `❌ ویڈیو نہیں مل سکی:\n${err?.message || err}`
        },
        { quoted: msg }
      );
    }
  }
};
