const { fetchJson, fetchBuffer } = require("../lib/mediaHelper");

module.exports = {
  name: "play",
  aliases: ["song", "playaudio", "audio"],
  category: "media",
  description: "Download and send audio song file",

  async execute(sock, msg, ctx) {
    const jid = ctx?.jid || msg?.key?.remoteJid;
    const query = String(ctx?.argsText || (ctx?.args || []).join(" ") || "").trim();
    if (!query) {
      await sock.sendMessage(jid, { text: "استعمال: `.play گانے کا نام`" }, { quoted: msg });
      return;
    }

    const apiBase = String(process.env.DOWNLOAD_API_URL || "").trim();
    if (!apiBase) {
      await sock.sendMessage(
        jid,
        { text: "آڈیو ڈاؤن لوڈ کے لیے Railway میں `DOWNLOAD_API_URL` سیٹ نہیں ہے۔" },
        { quoted: msg }
      );
      return;
    }

    try {
      const sep = apiBase.includes("?") ? "&" : "?";
      const data = await fetchJson(`${apiBase}${sep}type=audio&q=${encodeURIComponent(query)}`);
      const audioUrl = data?.audioUrl || data?.url || data?.result?.audio;
      if (!audioUrl) {
        await sock.sendMessage(jid, { text: "اس گانے کی آڈیو فائل نہیں ملی۔" }, { quoted: msg });
        return;
      }

      const buf = await fetchBuffer(audioUrl);
      await sock.sendMessage(
        jid,
        {
          audio: buf,
          mimetype: "audio/mpeg",
          ptt: false
        },
        { quoted: msg }
      );
    } catch (err) {
      await sock.sendMessage(jid, { text: `آڈیو نہیں بھیجی جا سکی: ${err.message}` }, { quoted: msg });
    }
  }
};
