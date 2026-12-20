const { getTtsUrl } = require("../lib/social");

module.exports = {
  name: "tts",
  aliases: ["say", "voice"],
  category: "social",
  description: "Convert text into voice note using google-tts-api",

  async execute(sock, msg, ctx) {
    const { jid, args } = ctx;
    const text = (args || []).join(" ").trim();

    if (!text) {
      await sock.sendMessage(
        jid,
        { text: "इस्तेमाल: `.tts <text>`\nउदाहरण: `.tts Assalam o Alaikum`" },
        { quoted: msg }
      );
      return;
    }

    const url = getTtsUrl(text, "ur");
    await sock.sendMessage(
      jid,
      {
        audio: { url },
        mimetype: "audio/mpeg",
        ptt: true
      },
      { quoted: msg }
    );
  }
};
