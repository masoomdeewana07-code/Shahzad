const { searchYouTube } = require("../lib/social");

module.exports = {
  name: "play",
  aliases: ["song", "yt"],
  category: "social",
  description: "Search YouTube track and return top result details",

  async execute(sock, msg, ctx) {
    const { jid, args } = ctx;
    const query = (args || []).join(" ").trim();

    if (!query) {
      await sock.sendMessage(
        jid,
        { text: "इस्तेमाल: `.play <song name>`" },
        { quoted: msg }
      );
      return;
    }

    const results = await searchYouTube(query);
    if (!results.length) {
      await sock.sendMessage(
        jid,
        { text: "कोई रिजल्ट नहीं मिला।" },
        { quoted: msg }
      );
      return;
    }

    const top = results[0];
    await sock.sendMessage(
      jid,
      {
        text:
          `*SHAHZAD MD — Music Search*\n\n` +
          `• Title: *${top.title}*\n` +
          `• Channel: ${top.author || "Unknown"}\n` +
          `• Duration: ${top.duration || "N/A"}\n` +
          `• Link: ${top.url}`
      },
      { quoted: msg }
    );
  }
};
