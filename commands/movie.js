const { fetchJson, fetchBuffer } = require("../lib/mediaHelper");

module.exports = {
  name: "movie",
  aliases: ["film"],
  category: "media",
  description: "Search and send movie video file",

  async execute(sock, msg, ctx = {}) {
    const jid = ctx?.jid || msg?.key?.remoteJid;
    if (!jid) return;

    const title = String(ctx?.argsText || (ctx?.args || []).join(" ") || "").trim();
    if (!title) {
      await sock.sendMessage(jid, { text: "استعمال: `.movie مووی کا نام`" }, { quoted: msg });
      return;
    }

    const apiBase = String(process.env.MOVIE_API_URL || process.env.DOWNLOAD_API_URL || "").trim();
    if (!apiBase) {
      await sock.sendMessage(
        jid,
        { text: "مووی سروس کے لیے Railway میں `MOVIE_API_URL` سیٹ نہیں ہے۔" },
        { quoted: msg }
      );
      return;
    }

    try {
      const sep = apiBase.includes("?") ? "&" : "?";
      const data = await fetchJson(`${apiBase}${sep}type=movie&q=${encodeURIComponent(title)}`);
      const movieUrl = data?.movieUrl || data?.videoUrl || data?.url || data?.result?.video;
      if (!movieUrl) {
        await sock.sendMessage(jid, { text: "اس نام کی مووی نہیں ملی۔" }, { quoted: msg });
        return;
      }

      const buf = await fetchBuffer(movieUrl);
      await sock.sendMessage(
        jid,
        {
          video: buf,
          mimetype: "video/mp4",
          caption: data?.title || title
        },
        { quoted: msg }
      );
    } catch (err) {
      await sock.sendMessage(jid, { text: `مووی نہیں بھیجی جا سکی: ${err?.message || err}` }, { quoted: msg });
    }
  }
};
