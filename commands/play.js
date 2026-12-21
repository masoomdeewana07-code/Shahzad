
const { fetchMediaFromApi } = require("../lib/mediaDownloader");

module.exports = {
  name: "play",
  aliases: ["song", "playaudio", "audio"],
  category: "media",
  description: "Download and send audio songs",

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
            "🎵 آڈیو گانا منگوانے کا طریقہ:\n\n" +
            "مثال: `.play Arijit Singh song`"
        },
        { quoted: msg }
      );
      return;
    }

    try {
      await sock.sendMessage(
        jid,
        { text: "🎵 آڈیو گانا تلاش کیا جا رہا ہے، انتظار کریں..." },
        { quoted: msg }
      );

      const result = await fetchMediaFromApi(query, "audio");

      if (!result?.buffer || !result.buffer.length) {
        throw new Error("آڈیو فائل نہیں ملی۔");
      }

      await sock.sendMessage(
        jid,
        {
          audio: result.buffer,
          mimetype: result.mimetype || "audio/mpeg",
          ptt: false,
          fileName: `${result.title || query}.mp3`
        },
        { quoted: msg }
      );

    } catch (err) {
      console.error("[PLAY ERROR]", err);

      await sock.sendMessage(
        jid,
        {
          text: `❌ آڈیو نہیں مل سکی:\n${err?.message || err}`
        },
        { quoted: msg }
      );
    }
  }
};
