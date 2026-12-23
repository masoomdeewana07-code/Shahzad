const { fetchMediaFromApi } = require("../lib/mediaDownloader");

function searchReply(results) {
  if (!Array.isArray(results) || !results.length) return "";

  return [
    "🎬 متعلقہ ویڈیو سرچ نتائج",
    "",
    ...results.slice(0, 6).map((item, index) =>
      `${index + 1}. ${item.title}\n${item.duration ? `⏱️ ${item.duration}\n` : ""}${item.url}`
    ),
    "",
    "نوٹ: یہ سرچ لنکس ہیں؛ صرف مجاز/آفیشل مواد ہی ڈاؤن لوڈ کیا جا سکتا ہے۔"
  ].join("\n");
}

module.exports = {
  name: "video",
  aliases: ["playvideo", "ytmp4"],
  category: "media",
  description: "Search and send licensed video; otherwise show regional source links",

  async execute(sock, msg, ctx = {}) {
    const jid = ctx.jid || msg?.key?.remoteJid;
    if (!jid) return;

    const query = String(
      ctx.argsText || (ctx.args || []).join(" ") || ""
    ).trim();

    if (!query) {
      return sock.sendMessage(
        jid,
        { text: "🎬 مثال: .video پنجابی گانا" },
        { quoted: msg }
      );
    }

    try {
      const result = await fetchMediaFromApi(query, "video");

      await sock.sendMessage(
        jid,
        {
          video: result.buffer,
          mimetype: result.mimetype || "video/mp4",
          caption: result.title || query
        },
        { quoted: msg }
      );
    } catch (error) {
      console.error("[VIDEO ERROR]", error?.message || error);

      const reply =
        searchReply(error.searchResults) ||
        "❌ مجاز ویڈیو فائل نہیں ملی۔ گانے یا ویڈیو کا نام بدل کر دوبارہ کوشش کریں۔";

      await sock.sendMessage(
        jid,
        { text: reply },
        { quoted: msg }
      );
    }
  }
};
