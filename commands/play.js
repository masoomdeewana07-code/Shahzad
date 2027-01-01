const { fetchMediaFromApi, BOT_SIGNATURE } = require("../lib/mediaDownloader");

function formatSearchList(results) {
  if (!Array.isArray(results) || !results.length) return "";
  return [
    "🎵 *Song Search Results*",
    "",
    ...results.slice(0, 5).map((item, i) =>
      `${i + 1}. *${item.title}*\n👤 ${item.channel} | 👁️ ${item.views} | ⏱️ ${item.duration}\n${item.url}`
    ),
    "",
    BOT_SIGNATURE
  ].join("\n\n");
}

module.exports = {
  name: "play",
  aliases: ["song", "playaudio", "audio"],
  category: "media",
  description: "Search and send audio with thumbnail and metadata",

  async execute(sock, msg, ctx = {}) {
    const jid = ctx.jid || msg?.key?.remoteJid;
    if (!jid) return;

    const query = String(ctx.argsText || (ctx.args || []).join(" ") || "").trim();
    if (!query) {
      return sock.sendMessage(jid, { text: "Usage: .play <song name>" }, { quoted: msg });
    }

    try {
      const result = await fetchMediaFromApi(query, "audio");

      if (result.thumbnailBuffer) {
        await sock.sendMessage(jid, { image: result.thumbnailBuffer, caption: result.infoCard }, { quoted: msg });
      } else {
        await sock.sendMessage(jid, { text: result.infoCard }, { quoted: msg });
      }

      await sock.sendMessage(
        jid,
        {
          audio: result.buffer,
          mimetype: result.mimetype || "audio/mpeg",
          ptt: false,
          fileName: `${String(result.title || "song").replace(/[^\w.-]/g, "_").slice(0, 60)}.mp3`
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
        ? `${resultsText}\n\nAudio delivery needs an authorized media provider. Configure ${envname} or YT_DOWNLOAD_API_URL in Railway.`
        : `Unable to send audio: ${error.message}\n\nConfigure ${envname} or YT_DOWNLOAD_API_URL with an authorized provider.\n\n${BOT_SIGNATURE}`;

      await sock.sendMessage(jid, { text }, { quoted: msg }).catch(() => {});
    }
  }
};
