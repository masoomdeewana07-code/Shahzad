const { fetchJson, fetchBuffer } = require("../lib/mediaHelper");

module.exports = {
  name: "video",
  aliases: ["playvideo"],
  category: "media",
  description: "Download and send video file",

  async execute(sock, msg, ctx) {
    const jid = ctx?.jid || msg?.key?.remoteJid;
    const query = String(ctx?.argsText || (ctx?.args || []).join(" ") || "").trim();
    if (!query) {
      await sock.sendMessage(jid, { text: "استعمال: `.video ویڈیو کا نام`" }, { quoted: msg });
      return;
    }

    const apiBase = String(process.env.DOWNLOAD_API_URL || "").trim();
    if (!apiBase) {
      await sock.sendMessage(
        jid,
        { text: "ویڈیو ڈاؤن لوڈ کے لیے Railway میں `DOWNLOAD_API_URL` سیٹ نہیں ہے۔" },
        { quoted: msg }
      );
      return;
    }

    try {
      const sep = apiBase.includes("?") ? "&" : "?";
      const data = await fetchJson(`${apiBase}${sep}type=video&q=${encodeURIComponent(query)}`);
      const videoUrl = data?.videoUrl || data?.url || data?.result?.video;
      if (!videoUrl) {
        await sock.sendMessage(jid, { text: "اس نام کی ویڈیو نہیں ملی۔" }, { quoted: msg });
        return;
      }

      const buf = await fetchBuffer(videoUrl);
      await sock.sendMessage(
        jid,
        {
          video: buf,
          mimetype: "video/mp4",
          caption: data?.title || query
        },
        { quoted: msg }
      );
    } catch (err) {
      await sock.sendMessage(jid, { text: `ویڈیو نہیں بھیجی جا سکی: ${err.message}` }, { quoted: msg });
    }
  }
};
