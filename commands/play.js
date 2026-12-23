const { fetchMediaFromApi } = require("../lib/mediaDownloader");

function searchReply(results, kind) {
  if (!Array.isArray(results) || !results.length) return "";

  const heading = kind === "audio" ? "🎵 متعلقہ گانے" : "🎬 متعلقہ ویڈیوز";

  return [
    heading,
    "",
    ...results.slice(0, 6).map((item, index) =>
      `${index + 1}. ${item.title}\n${item.duration ? `⏱️ ${item.duration}\n` : ""}${item.url}`
    ),
    "",
    "نوٹ: یہ سرچ لنکس ہیں؛ صرف مجاز/آفیشل مواد ہی ڈاؤن لوڈ کیا جا سکتا ہے۔"
  ].join("\n");
}

module.exports = {
  name: "play",
  aliases: ["song", "playaudio", "audio"],
  category: "media",
  description: "Search and send licensed audio; otherwise show regional source links",

  async execute(sock, msg, ctx = {}) {
    const jid = ctx.jid || msg?.key?.remoteJid;
    if (!jid) return;

    const query = String(
      ctx.argsText || (ctx.args || []).join(" ") || ""
    ).trim();

    if (!query) {
      return sock.sendMessage(
        jid,
        { text: "🎵 مثال: .play سرائیکی گانا" },
        { quoted: msg }
      );
    }

    try {
      const result = await fetchMediaFromApi(query, "audio");

      await sock.sendMessage(
        jid,
        {
          audio: result.buffer,
          mimetype: result.mimetype || "audio/mpeg",
          ptt: false
        },
        { quoted: msg }
      );
    } catch (error) {
      console.error("[PLAY ERROR]", error?.message || error);

      const reply =
        searchReply(error.searchResults, "audio") ||
        "❌ مجاز آڈیو فائل نہیں ملی۔ گانے کا نام یا لکھائی بدل کر دوبارہ کوشش کریں۔";

      await sock.sendMessage(
        jid,
        { text: reply },
        { quoted: msg }
      );
    }
  }
};
