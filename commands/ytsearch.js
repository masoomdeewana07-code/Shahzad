const { searchYouTube } = require("../lib/social");

module.exports = {
  name: "yts",
  aliases: ["ytsearch", "searchyt"],
  category: "social",
  description: "Search YouTube videos",

  async execute(sock, msg, ctx) {
    const { jid, args } = ctx;
    const query = (args || []).join(" ").trim();

    if (!query) {
      await sock.sendMessage(
        jid,
        { text: "Usage: `.yts <song or topic>`" },
        { quoted: msg }
      );
      return;
    }

    const results = await searchYouTube(query);
    if (!results.length) {
      await sock.sendMessage(
        jid,
        { text: "Koi result nahi mila." },
        { quoted: msg }
      );
      return;
    }

    const lines = results.map(
      (item, idx) =>
        `${idx + 1}. *${item.title}* (${item.duration})\n   ${item.url}`
    );

    await sock.sendMessage(
      jid,
      { text: `*SHAHZAD MD — YouTube Search*\n\n${lines.join("\n\n")}` },
      { quoted: msg }
    );
  }
};
