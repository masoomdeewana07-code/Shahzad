
const { fetchJson, fetchBuffer } = require("../lib/mediaHelper");

const MAX_VIDEO_SIZE = 64 * 1024 * 1024;

function getMovieUrl(data) {
  return (
    data?.movieUrl ||
    data?.videoUrl ||
    data?.url ||
    data?.result?.video ||
    data?.result?.movieUrl ||
    data?.data?.videoUrl ||
    data?.data?.url ||
    null
  );
}

function getMovieTitle(data, fallback) {
  return (
    data?.title ||
    data?.movieTitle ||
    data?.result?.title ||
    data?.data?.title ||
    fallback
  );
}

module.exports = {
  name: "movie",
  aliases: ["film"],
  category: "media",
  description: "Search and send authorized movie videos",

  async execute(sock, msg, ctx = {}) {
    const jid = ctx?.jid || msg?.key?.remoteJid;
    if (!jid) return;

    const title = String(
      ctx?.argsText || (ctx?.args || []).join(" ") || ""
    ).trim();

    if (!title) {
      return sock.sendMessage(
        jid,
        {
          text:
            "🎬 *SHAHZAD MD MOVIE*\n\n" +
            "استعمال:\n" +
            "`.movie Movie Name`\n\n" +
            "مثال: `.movie Big Buck Bunny`"
        },
        { quoted: msg }
      );
    }

    const apiBase = String(
      process.env.MOVIE_API_URL ||
      process.env.DOWNLOAD_API_URL ||
      ""
    ).trim();

    if (!apiBase) {
      return sock.sendMessage(
        jid,
        {
          text: "❌ Railway میں MOVIE_API_URL موجود نہیں ہے۔"
        },
        { quoted: msg }
      );
    }

    try {
      await sock.sendMessage(
        jid,
        {
          text: `🎬 *SHAHZAD MD*\n\n🔎 تلاش جاری ہے: ${title}`
        },
        { quoted: msg }
      );

      const separator = apiBase.includes("?") ? "&" : "?";

      const apiUrl =
        `${apiBase}${separator}` +
        `type=movie&q=${encodeURIComponent(title)}`;

      const data = await fetchJson(apiUrl);

      if (!data || typeof data !== "object") {
        throw new Error("API کا جواب درست نہیں ہے۔");
      }

      if (data.error) {
        throw new Error(String(data.error));
      }

      const movieUrl = getMovieUrl(data);

      if (
        !movieUrl ||
        typeof movieUrl !== "string" ||
        !/^https?:\/\//i.test(movieUrl)
      ) {
        throw new Error("API نے درست ویڈیو لنک نہیں دیا۔");
      }

      const movieBuffer = await fetchBuffer(movieUrl);

      if (!movieBuffer?.length) {
        throw new Error("مووی فائل خالی ہے۔");
      }

      if (movieBuffer.length > MAX_VIDEO_SIZE) {
        throw new Error(
          "ویڈیو 64 MB سے بڑی ہے۔ براہ کرم چھوٹی یا کم سائز والی فائل استعمال کریں۔"
        );
      }

      const movieTitle = getMovieTitle(data, title);

      await sock.sendMessage(
        jid,
        {
          video: movieBuffer,
          mimetype: "video/mp4",
          caption:
            `🎬 *${movieTitle}*\n\n` +
            `📥 SHAHZAD MD\n` +
            `👑 SHAHZAD ZAKHMI 007`
        },
        { quoted: msg }
      );

    } catch (err) {
      console.error("[MOVIE COMMAND ERROR]", err);

      await sock.sendMessage(
        jid,
        {
          text:
            `❌ *مووی نہیں بھیجی جا سکی*\n\n` +
            `${String(err?.message || err).slice(0, 700)}\n\n` +
            `👑 SHAHZAD MD`
        },
        { quoted: msg }
      );
    }
  }
};
