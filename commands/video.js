const { fetchMediaFromApi, BOT_SIGNATURE } = require("../lib/mediaDownloader");

const MAX_SIZE = 64 * 1024 * 1024;

function searchReply(results) {
  if (!Array.isArray(results) || !results.length) return "";
  return [
    "🎬 *Pakistani & Indian Video Search*",
    "",
    ...results.slice(0, 6).map((item, i) =>
      [
        `${i + 1}. *${item.title || "Video"}*`,
        `👤 ${item.channel || "Unknown"} | 👁️ ${item.views || "N/A"} | ⏱️ ${item.duration || "N/A"}`,
        item.url || ""
      ].filter(Boolean).join("\n")
    ),
    "",
    BOT_SIGNATURE
  ].join("\n\n");
}

module.exports = {
  name: "video",
  aliases: ["playvideo", "videoplay", "vid"],
  category: "media",
  description: "Search and send Pakistani & Indian videos with info",

  async execute(sock, msg, ctx = {}) {
    const jid = ctx.jid || msg?.key?.remoteJid;
    if (!jid) return;

    const query = String(ctx.argsText || (ctx.args || []).join(" ") || "").trim();
    if (!query) {
      return sock.sendMessage(jid, { text: "🎬 Usage: .video <song name>" }, { quoted: msg });
    }

    try {
      const result = await fetchMediaFromApi(query, "video");

      if (!Buffer.isBuffer(result?.buffer) || !result.buffer.length || result.buffer.length > MAX_SIZE) {
        throw new Error("Video is empty or exceeds 64 MB limit.");
      }

      await sock.sendMessage(
        jid,
        {
          video: result.buffer,
          mimetype: result.mimetype || "video/mp4",
          fileName: `${String(result.title || "video").replace(/[^\w.-]/g, "_").slice(0, 70)}.mp4`,
          caption: result.infoCard || `🎬 ${result.title || query}\n\n${BOT_SIGNATURE}`
        },
        { quoted: msg }
      );
    } catch (error) {
      console.error("[VIDEO ERROR]", error?.message || error);

      if (error.thumbnailBuffer) {
        await sock.sendMessage(
          jid,
          { image: error.thumbnailBuffer, caption: error.infoCard || BOT_SIGNATURE },
          { quoted: msg }
        ).catch(() => {});
      }

      const reply = searchReply(error.searchResults) || "❌ No downloadable video found.";
      await sock.sendMessage(jid, { text: reply }, { quoted: msg }).catch(() => {});
    }
  }
};
