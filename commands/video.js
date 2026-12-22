
const { fetchMediaFromApi } = require("../lib/mediaDownloader");

module.exports = {
  name: "play",
  aliases: ["song", "playaudio", "audio"],
  category: "media",
  description: "Search and send authorized audio",

  async execute(sock, msg, ctx = {}) {
    const jid = ctx.jid || msg?.key?.remoteJid;
    if (!jid) return;

    const query = String(
      ctx.argsText || (ctx.args || []).join(" ") || ""
    ).trim();

    if (!query) {
      return sock.sendMessage(
        jid,
        { text: "🎵 مثال: .play song name" },
        { quoted: msg }
      );
    }

    try {
      const result = await fetchMediaFromApi(query, "audio");

      await sock.sendMessage(
        jid,
        {
          audio: result.buffer,
          mimetype: result.mimetype,
          ptt: false
        },
        { quoted: msg }
      );
    } catch (error) {
      console.error("[PLAY ERROR]", error);

      await sock.sendMessage(
        jid,
        { text: "❌ آڈیو نہیں مل سکی۔ دوسرا نام آزمائیں۔" },
        { quoted: msg }
      );
    }
  }
};
