const { fetchJson, fetchBuffer } = require("../lib/mediaHelper");

module.exports = {
  name: "play",
  aliases: ["song", "playaudio", "audio", "video", "playvideo", "ytmp4"],
  category: "media",
  description: "Download and send audio song or video song file",

  async execute(sock, msg, ctx = {}) {
    const jid = ctx?.jid || msg?.key?.remoteJid;
    if (!jid) return;

    const query = String(ctx?.argsText || (ctx?.args || []).join(" ") || "").trim();
    if (!query) {
      await sock.sendMessage(
        jid,
        { text: "استعمال:\n• `.play گانے کا نام` (آڈیو)\n• `.video گانے کا نام` (ویڈیو)" },
        { quoted: msg }
      );
      return;
    }

    const invoked = String(ctx?.commandName || "play").toLowerCase();
    const wantsVideo =
      ["video", "playvideo", "ytmp4"].includes(invoked) ||
      /\b(video|mp4)\b/i.test(query);

    const apiBase = String(process.env.DOWNLOAD_API_URL || "").trim();
    if (!apiBase) {
      await sock.sendMessage(
        jid,
        { text: "آڈیو/ویڈیو ڈاؤن لوڈ کے لیے Railway میں `DOWNLOAD_API_URL` سیٹ نہیں ہے۔" },
        { quoted: msg }
      );
      return;
    }

    try {
      const cleanQuery = query.replace(/\b(video|mp4)\b/gi, "").trim() || query;
      const type = wantsVideo ? "video" : "audio";
      const sep = apiBase.includes("?") ? "&" : "?";
      const data = await fetchJson(`${apiBase}${sep}type=${type}&q=${encodeURIComponent(cleanQuery)}`);

      if (wantsVideo) {
        const videoUrl = data?.videoUrl || data?.movieUrl || data?.url || data?.result?.video;
        if (!videoUrl) {
          await sock.sendMessage(jid, { text: "اس گانے کی ویڈیو فائل نہیں ملی۔" }, { quoted: msg });
          return;
        }
        const buf = await fetchBuffer(videoUrl);
        await sock.sendMessage(
          jid,
          {
            video: buf,
            mimetype: "video/mp4",
            caption: data?.title || cleanQuery
          },
          { quoted: msg }
        );
        return;
      }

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
      await sock.sendMessage(
        jid,
        { text: `${wantsVideo ? "ویڈیو" : "آڈیو"} نہیں بھیجی جا سکی: ${err?.message || err}` },
        { quoted: msg }
      );
    }
  }
};
