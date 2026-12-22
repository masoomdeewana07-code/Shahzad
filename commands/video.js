
const { fetchMediaFromApi } = require("../lib/mediaDownloader");

module.exports = {
  name: "video",
  aliases: [],
  category: "media",
  description: "Search and send authorized video",

  async execute(sock, msg, ctx = {}) {
    const jid = ctx.jid || msg?.key?.remoteJid;
    if (!jid) return;

    const query = String(
      ctx.argsText || (ctx.args || []).join(" ") || ""
    ).trim();

    if (!query) {
      return sock.sendMessage(
        jid,
        { text: "🎬 مثال: .video video name" },
        { quoted: msg }
      );
    }

    try {
      const result = await fetchMediaFromApi(query, "video");

      await sock.sendMessage(
        jid,
        {
          video: result.buffer,
          mimetype: "video/mp4"
        },
        { quoted: msg }
      );
    } catch (error) {
      console.error("[VIDEO ERROR]", error);

      await sock.sendMessage(
        jid,
        { text: "❌ ویڈیو نہیں مل سکی۔ دوسرا نام آزمائیں۔" },
        { quoted: msg }
      );
    }
  }
};
