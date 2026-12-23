
const { fetchMediaFromApi } = require("../lib/mediaDownloader");

function searchReply(results) {
  if (!Array.isArray(results) || !results.length) return "";

  return [
    "🎵 Related Song Search Results",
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
  name: "play",
  aliases: ["song", "playaudio", "audio"],
  category: "media",
  description: "Search and send licensed audio",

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

      if (!result?.buffer || !Buffer.isBuffer(result.buffer)) {
        throw new Error("Invalid audio response.");
      }

      await sock.sendMessage(
        jid,
        {
          audio: result.buffer,
          mimetype: result.mimetype || "audio/mpeg",
          ptt: false,
          fileName: `${String(result.title || "song").slice(0, 80)}.mp3`
        },
        { quoted: msg }
      );

    } catch (error) {
      console.error("[PLAY ERROR]", error?.message || error);

      const reply =
        searchReply(error.searchResults) ||
        "❌ No licensed audio file was found. Try another song name.";

      await sock.sendMessage(
        jid,
        { text: reply },
        { quoted: msg }
      ).catch(() => {});
    }
  }
};
