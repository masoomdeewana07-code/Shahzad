const { fetchJson, fetchBuffer } = require("../lib/mediaHelper");

function extractVideoUrl(data) {
  return (
    data?.videoUrl ||
    data?.movieUrl ||
    data?.downloadUrl ||
    data?.url ||
    data?.result?.video ||
    data?.result?.videoUrl ||
    data?.result?.url ||
    data?.data?.videoUrl ||
    data?.data?.url ||
    ""
  );
}

module.exports = {
  name: "video",
  aliases: ["playvideo", "ytmp4"],
  category: "media",
  usage: ".video ویڈیو کا نام",
  description: "Download and send video file",

  async execute(sock, msg, ctx = {}) {
    const jid = ctx?.jid || msg?.key?.remoteJid;
    if (!jid || typeof sock?.sendMessage !== "function") return;

    const query = String(ctx?.argsText || (Array.isArray(ctx?.args) ? ctx.args.join(" ") : "") || "").trim();
    if (!query) {
      await sock.sendMessage(jid, { text: "استعمال: `.video ویڈیو کا نام`" }, { quoted: msg });
      return;
    }

    const apiBase = String(process.env.DOWNLOAD_API_URL || process.env.MOVIE_API_URL || "").trim();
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
      const videoUrl = extractVideoUrl(data);

      if (!videoUrl) {
        await sock.sendMessage(jid, { text: "اس نام کی ویڈیو نہیں ملی۔" }, { quoted: msg });
        return;
      }

      const buf = await fetchBuffer(videoUrl);
      if (!buf || !buf.length) {
        await sock.sendMessage(jid, { text: "ویڈیو فائل خالی آئی، دوبارہ کوشش کریں۔" }, { quoted: msg });
        return;
      }

      const title = data?.title || data?.result?.title || query;
      await sock.sendMessage(
        jid,
        {
          video: buf,
          mimetype: "video/mp4",
          caption: title
        },
        { quoted: msg }
      );
    } catch (err) {
      await sock.sendMessage(
        jid,
        { text: `ویڈیو نہیں بھیجی جا سکی: ${err?.message || err}` },
        { quoted: msg }
      );
    }
  }
};
