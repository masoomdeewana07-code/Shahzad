
const { fetchMediaFromApi } = require("../lib/mediaDownloader");

const MAX_SIZE = 64 * 1024 * 1024;

function searchReply(results) {
  if (!Array.isArray(results) || !results.length) {
    return "";
  }

  return [
    "🎵 Pakistani & Indian Song Search",
    "",
    ...results.slice(0, 8).map((item, index) => {
      return [
        `${index + 1}. ${item.title || "Song"}`,
        item.duration ? `⏱️ ${item.duration}` : "",
        item.url || ""
      ].filter(Boolean).join("\n");
    }),
    "",
    "Only authorized downloadable audio can be sent directly."
  ].join("\n\n");
}

module.exports = {
  name: "play",
  aliases: ["song", "playaudio", "audio"],
  category: "media",
  description: "Search Pakistani and Indian songs",

  async execute(sock, msg, ctx = {}) {
    const jid = ctx.jid || msg?.key?.remoteJid;
    if (!jid) return;

    const query = String(
      ctx.argsText || (ctx.args || []).join(" ") || ""
    ).trim();

    if (!query) {
      return sock.sendMessage(
        jid,
        { text: "🎵 Usage: .play song name" },
        { quoted: msg }
      );
    }

    try {
      const result = await fetchMediaFromApi(query, "audio");

      if (!Buffer.isBuffer(result?.buffer)) {
        throw new Error("Invalid audio response.");
      }

      if (!result.buffer.length || result.buffer.length > MAX_SIZE) {
        throw new Error("Audio is empty or exceeds the 64 MB limit.");
      }

      const extension = String(result.mimetype || "").includes("ogg")
        ? "ogg"
        : String(result.mimetype || "").includes("mp4")
          ? "m4a"
          : String(result.mimetype || "").includes("wav")
            ? "wav"
            : "mp3";

      await sock.sendMessage(
        jid,
        {
          audio: result.buffer,
          mimetype: result.mimetype || "audio/mpeg",
          ptt: false,
          fileName: `${String(result.title || "song")
            .replace(/[^\w.-]/g, "_")
            .slice(0, 70)}.${extension}`
        },
        { quoted: msg }
      );

    } catch (error) {
      console.error("[PLAY ERROR]", error?.message || error);

      const reply =
        searchReply(error.searchResults) ||
        "❌ No authorized audio file was found. Please try another song name.";

      await sock.sendMessage(
        jid,
        { text: reply },
        { quoted: msg }
      ).catch(err => {
        console.error("[PLAY REPLY ERROR]", err?.message || err);
      });
    }
  }
};
