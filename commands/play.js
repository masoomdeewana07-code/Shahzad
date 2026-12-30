const { fetchMediaFromApi, BOT_SIGNATURE } = require("../lib/mediaDownloader");

const MAX_SIZE = 64 * 1024 * 1024;

function searchReply(results) {
  if (!Array.isArray(results) || !results.length) return "";
  return [
    "🎵 *Pakistani & Indian Song Search*",
    "",
    ...results.slice(0, 6).map((item, i) =>
      [
        `${i + 1}. *${item.title || "Song"}*`,
        `👤 ${item.channel || "Unknown"} | 👁️ ${item.views || "N/A"} | ⏱️ ${item.duration || "N/A"}`,
        item.url || ""
      ].filter(Boolean).join("\n")
    ),
    "",
    BOT_SIGNATURE
  ].join("\n\n");
}

module.exports = {
  name: "play",
  aliases: ["song", "playaudio", "audio"],
  category: "media",
  description: "Search and send Pakistani & Indian songs with thumbnail and info",

  async execute(sock, msg, ctx = {}) {
    const jid = ctx.jid || msg?.key?.remoteJid;
    if (!jid) return;

    const query = String(ctx.argsText || (ctx.args || []).join(" ") || "").trim();
    if (!query) {
      return sock.sendMessage(jid, { text: "🎵 Usage: .play <song name>" }, { quoted: msg });
    }

    try {
      const result = await fetchMediaFromApi(query, "audio");

      if (result.thumbnailBuffer) {
        await sock.sendMessage(
          jid,
          { image: result.thumbnailBuffer, caption: result.infoCard },
          { quoted: msg }
        );
      } else if (result.infoCard) {
        await sock.sendMessage(jid, { text: result.infoCard }, { quoted: msg });
      }

      if (!Buffer.isBuffer(result?.buffer) || !result.buffer.length || result.buffer.length > MAX_SIZE) {
        throw new Error("Audio is empty or exceeds 64 MB limit.");
      }

      const ext = String(result.mimetype || "").includes("ogg")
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
          fileName: `${String(result.title || "song").replace(/[^\w.-]/g, "_").slice(0, 70)}.${ext}`
        },
        { quoted: msg }
      );
    } catch (error) {
      console.error("[PLAY ERROR]", error?.message || error);

      if (error.thumbnailBuffer) {
        await sock.sendMessage(
          jid,
          { image: error.thumbnailBuffer, caption: error.infoCard || BOT_SIGNATURE },
          { quoted: msg }
        ).catch(() => {});
      }

      const reply = searchReply(error.searchResults) || "❌ No downloadable audio found.";
      await sock.sendMessage(jid, { text: reply }, { quoted: msg }).catch(() => {});
    }
  }
};
