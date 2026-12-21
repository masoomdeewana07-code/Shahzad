const { fetchJson, fetchBuffer } = require("../lib/mediaHelper");

function parsePlayRequest(commandName, rawInput) {
  const cmd = String(commandName || "play").toLowerCase();
  let text = String(rawInput || "").trim();

  let mode = ["video", "playvideo", "ytmp4"].includes(cmd) ? "video" : "audio";

  if (/^(video\s*song|video|mp4)\b/i.test(text)) {
    mode = "video";
    text = text.replace(/^(video\s*song|video|mp4)\b/i, "").trim();
  } else if (/^(audio\s*song|song|audio|mp3)\b/i.test(text)) {
    mode = "audio";
    text = text.replace(/^(audio\s*song|song|audio|mp3)\b/i, "").trim();
  }

  if (/\b(video\s*song|video|mp4)\b/i.test(text)) {
    mode = "video";
    text = text.replace(/\b(video\s*song|video|mp4)\b/gi, "").trim();
  } else if (/\b(audio\s*song|song|audio|mp3)\b/i.test(text)) {
    mode = "audio";
    text = text.replace(/\b(audio\s*song|song|audio|mp3)\b/gi, "").trim();
  }

  return { mode, query: text || rawInput.trim() };
}

function extractMediaUrl(data, mode) {
  if (mode === "video") {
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
  return (
    data?.audioUrl ||
    data?.downloadUrl ||
    data?.url ||
    data?.result?.audio ||
    data?.result?.audioUrl ||
    data?.result?.url ||
    data?.data?.audioUrl ||
    data?.data?.url ||
    ""
  );
}

module.exports = {
  name: "play",
  aliases: ["song", "playaudio", "audio", "playvideo", "ytmp4"],
  category: "media",
  description: "Download and send audio song or video song file",

  async execute(sock, msg, ctx = {}) {
    const jid = ctx?.jid || msg?.key?.remoteJid;
    if (!jid) return;

    const rawInput = String(ctx?.argsText || (ctx?.args || []).join(" ") || "").trim();
    if (!rawInput) {
      await sock.sendMessage(
        jid,
        {
          text:
            "استعمال:\n" +
            "• `.play گانے کا نام`\n" +
            "• `.play song گانے کا نام`\n" +
            "• `.play video song گانے کا نام`\n" +
            "• `.video گانے کا نام`"
        },
        { quoted: msg }
      );
      return;
    }

    const apiBase = String(process.env.DOWNLOAD_API_URL || "").trim();
    if (!apiBase) {
      await sock.sendMessage(
        jid,
        { text: "آڈیو/ویڈیو ڈاؤن لوڈ کے لیے Railway میں `DOWNLOAD_API_URL` سیٹ نہیں ہے۔" },
        { quoted: msg }
      );
      return;
    }

    const { mode, query } = parsePlayRequest(ctx?.commandName, rawInput);

    try {
      const sep = apiBase.includes("?") ? "&" : "?";
      const data = await fetchJson(`${apiBase}${sep}type=${mode}&q=${encodeURIComponent(query)}`);
      const mediaUrl = extractMediaUrl(data, mode);

      if (!mediaUrl) {
        await sock.sendMessage(
          jid,
          { text: `اس گانے کی ${mode === "video" ? "ویڈیو" : "آڈیو"} فائل نہیں ملی۔` },
          { quoted: msg }
        );
        return;
      }

      const buf = await fetchBuffer(mediaUrl);
      if (mode === "video") {
        await sock.sendMessage(
          jid,
          { video: buf, mimetype: "video/mp4", caption: data?.title || query },
          { quoted: msg }
        );
        return;
      }

      await sock.sendMessage(
        jid,
        { audio: buf, mimetype: "audio/mpeg", ptt: false },
        { quoted: msg }
      );
    } catch (err) {
      await sock.sendMessage(
        jid,
        { text: `${mode === "video" ? "ویڈیو" : "آڈیو"} نہیں بھیجی جا سکی: ${err?.message || err}` },
        { quoted: msg }
      );
    }
  }
};
