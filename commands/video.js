const { fetchMediaFromApi, BOT_SIGNATURE } = require("../lib/mediaDownloader");

function formatSearchList(results) {
  if (!Array.isArray(results) || !results.length) return "";
  return [
    "🎬 *Video Search Results*",
    "",
    ...results.slice(0, 5).map((item, i) =>
      `${i + 1}. *${item.title}*\n👤 ${item.channel} | 👁️ ${item.views} | ⏱️ ${item.duration}\n${item.url}`
    ),
    "",
    BOT_SIGNATURE
  ].join("\n\n");
}

module.exports = {
  name: "video",
  aliases: ["playvideo", "videoplay", "vid"],
  category: "media",
  description: "Search and send video with metadata",

  async execute(sock, msg, ctx = {}) {
    const jid = ctx.jid || msg?.key?.remoteJid;
    if (!jid) return;

    const query = String(ctx.argsText || (ctx.args || []).join(" ") || "").trim();
    if (!query) {
      return sock.sendMessage(jid, { text: "Usage: .video <song or video name>" }, { quoted: msg });
    }

    try {
      const result = await fetchMediaFromApi(query, "video");

      await sock.sendMessage(
        jid,
        {
          video: result.buffer,
          mimetype: result.mimetype || "video/mp4",
          fileName: `${String(result.title || "video").replace(/[^\w.-]/g, "_").slice(0, 60)}.mp4`,
          caption: result.infoCard || `🎬 ${result.title}\n\n${BOT_SIGNATURE}`
        },
        { quoted: msg }
      );
    } catch (error) {
      if (error.thumbnailBuffer) {
        await sock.sendMessage(
          jid,
          { image: error.thumbnailBuffer, caption: error.infoCard || BOT_SIGNATURE },
          { quoted: msg }
        ).catch(() => {});
      }

      const resultsText = formatSearchList(error.searchResults);
      const text = resultsText
        ? `${resultsText}\n\nVideo delivery needs an authorized media provider. Configure ${envname} or YT_DOWNLOAD_API_URL in Railway.`
        : `Unable to send video: ${error.message}\n\nConfigure ${envname} or YT_DOWNLOAD_API_URL with an authorized provider.\n\n${BOT_SIGNATURE}`;

      await sock.sendMessage(jid, { text }, { quoted: msg }).catch(() => {});
    }
  }
};
