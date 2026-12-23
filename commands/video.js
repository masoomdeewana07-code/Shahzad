
const { fetchMediaFromApi } = require("../lib/mediaDownloader");

const MAX_SIZE = 64 * 1024 * 1024;

function searchReply(results) {
  if (!Array.isArray(results) || !results.length) {
    return "";
  }

  return [
    "🎬 Pakistani & Indian Video Search",
    "",
    ...results.slice(0, 8).map((item, index) => {
      return [
        `${index + 1}. ${item.title || "Video"}`,
        item.duration ? `⏱️ ${item.duration}` : "",
        item.url || ""
      ].filter(Boolean).join("\n");
    }),
    "",
    "Only authorized downloadable videos can be sent directly."
  ].join("\n\n");
}

module.exports = {
  name: "video",
  aliases: ["playvideo", "videoplay", "vid"],
  category: "media",
  description: "Search Pakistani and Indian videos",

  async execute(sock, msg, ctx = {}) {
    const jid = ctx.jid || msg?.key?.remoteJid;
    if (!jid) return;

    const query = String(
      ctx.argsText || (ctx.args || []).join(" ") || ""
    ).trim();

    if (!query) {
      return sock.sendMessage(
        jid,
        { text: "🎬 Usage: .video song name" },
        { quoted: msg }
      );
    }

    try {
      const result = await fetchMediaFromApi(query, "video");

      if (!Buffer.isBuffer(result?.buffer)) {
        throw new Error("Invalid video response.");
      }

      if (!result.buffer.length || result.buffer.length > MAX_SIZE) {
        throw new Error("Video is empty or exceeds the 64 MB limit.");
      }

      await sock.sendMessage(
        jid,
        {
          video: result.buffer,
          mimetype: result.mimetype || "video/mp4",
          fileName: `${String(result.title || "video")
            .replace(/[^\w.-]/g, "_")
            .slice(0, 70)}.mp4`,
          caption: `🎬 ${result.title || query}\n\nSHAHZAD MD`
        },
        { quoted: msg }
      );

    } catch (error) {
      console.error("[VIDEO ERROR]", error?.message || error);

      const reply =
        searchReply(error.searchResults) ||
        "❌ No authorized video file was found. Please try another name.";

      await sock.sendMessage(
        jid,
        { text: reply },
        { quoted: msg }
      ).catch(err => {
        console.error("[VIDEO REPLY ERROR]", err?.message || err);
      });
    }
  }
};
