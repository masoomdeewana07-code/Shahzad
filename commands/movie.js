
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

function isAuthorized(data) {
  const license = String(
    data?.license ||
    data?.result?.license ||
    data?.data?.license ||
    ""
  ).toLowerCase();

  return (
    data?.authorized === true ||
    data?.isAuthorized === true ||
    data?.publicDomain === true ||
    license.includes("public domain") ||
    license.includes("creative commons")
  );
}

module.exports = {
  name: "movie",
  aliases: ["film"],
  category: "media",
  description: "Search authorized movie videos",

  async execute(sock, msg, ctx = {}) {
    const jid = ctx.jid || msg?.key?.remoteJid;
    if (!jid) return;

    const title = String(
      ctx.argsText || (ctx.args || []).join(" ") || ""
    ).trim();

    if (!title) {
      return sock.sendMessage(
        jid,
        {
          text:
            "🎬 *SHAHZAD MD MOVIE*\n\n" +
            "Usage: .movie Movie Name\n" +
            "Example: .movie Big Buck Bunny"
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
        { text: "MOVIE_API_URL is missing in Railway variables." },
        { quoted: msg }
      );
    }

    try {
      await sock.sendMessage(
        jid,
        {
          text: `🎬 *SHAHZAD MD*\n\n🔎 Searching: ${title}`
        },
        { quoted: msg }
      );

      const separator = apiBase.includes("?") ? "&" : "?";
      const apiUrl =
        `${apiBase}${separator}type=movie&q=${encodeURIComponent(title)}`;

      const data = await fetchJson(apiUrl);

      if (!data || typeof data !== "object" || data.error) {
        throw new Error(String(data?.error || "Invalid API response."));
      }

      const movieUrl = getMovieUrl(data);

      if (
        typeof movieUrl !== "string" ||
        !/^https?:\/\//i.test(movieUrl)
      ) {
        throw new Error("No valid movie URL was returned.");
      }

      const movieTitle = String(getMovieTitle(data, title)).slice(0, 150);

      if (!isAuthorized(data)) {
        return sock.sendMessage(
          jid,
          {
            text:
              `🎬 *${movieTitle}*\n\n` +
              "The video license could not be verified, so it has not been downloaded.\n\n" +
              `🔗 Official/source link:\n${movieUrl}\n\n` +
              "👑 SHAHZAD ZAKHMI 007"
          },
          { quoted: msg }
        );
      }

      const movieBuffer = await fetchBuffer(movieUrl);

      if (!movieBuffer?.length) {
        throw new Error("The video file is empty.");
      }

      if (movieBuffer.length > MAX_VIDEO_SIZE) {
        throw new Error("Video exceeds the 64 MB size limit.");
      }

      await sock.sendMessage(
        jid,
        {
          video: movieBuffer,
          mimetype: "video/mp4",
          caption:
            `🎬 *${movieTitle}*\n\n` +
            "📥 SHAHZAD MD\n" +
            "👑 SHAHZAD ZAKHMI 007"
        },
        { quoted: msg }
      );

    } catch (err) {
      console.error("[MOVIE COMMAND ERROR]", err);

      await sock.sendMessage(
        jid,
        {
          text:
            "❌ Movie could not be sent.\n\n" +
            String(err?.message || err).slice(0, 500) +
            "\n\n👑 SHAHZAD MD"
        },
        { quoted: msg }
      ).catch(() => {});
    }
  }
};
