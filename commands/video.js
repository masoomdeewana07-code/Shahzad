
const { fetchMediaFromApi } = require("../lib/mediaDownloader");

function searchReply(results) {
  if (!Array.isArray(results) || !results.length) return "";

  return [
    "🎬 Related Video Search Results",
    "",
    ...results.slice(0, 6).map((item, index) =>
      `${index + 1}. ${item.title}\n` +
      `${item.duration ? `⏱️ ${item.duration}\n` : ""}` +
      `${item.url}`
    ),
    "",
    "These are search links. Only authorized media can be downloaded."
  ].join("\n");
}

module.exports = {
  name: "video",
  aliases: ["playvideo", "videoplay", "vid"],
  category: "media",
  description: "Search and send licensed videos",

  async execute(sock, msg, ctx = {}) {
    const jid = ctx.jid || msg?.key?.remoteJid;
    if (!jid) return;

    const query = String(
      ctx.argsText || (ctx.args || []).join(" ") || ""
    ).trim();

    if (!query) {
      return sock.sendMessage(
        jid,
        { text: "🎬 Usage: .video video name" },
        { quoted: msg }
      );
    }

    try {
      const result = await fetchMediaFromApi(query, "video");

      if (!result?.buffer || !Buffer.isBuffer(result.buffer)) {
        throw new Error("Invalid video response.");
      }

      if (result.buffer.length > 64 * 1024 * 1024) {
        throw new Error("Video exceeds the 64 MB size limit.");
      }

      await sock.sendMessage(
        jid,
        {
          video: result.buffer,
          mimetype: result.mimetype || "video/mp4",
          fileName: `${String(result.title || "video").slice(0, 80)}.mp4`,
          caption: `🎬 ${result.title || "Video"}\n\n© SHAHZAD MD`
        },
        { quoted: msg }
      );

    } catch (error) {
      console.error("[VIDEO ERROR]", error?.message || error);

      const reply =
        searchReply(error.searchResults) ||
        "❌ No licensed video file was found. Try another video name.";

      await sock.sendMessage(
        jid,
        { text: reply },
        { quoted: msg }
      ).catch(() => {});
    }
  }
};
