const { createSticker } = require("../../lib/sticker");

module.exports = {
  name: "sticker",
  aliases: ["s", "st"],
  category: "sticker",
  description: "Convert an image or video into a sticker",

  async execute(sock, msg, ctx = {}) {
    const jid = ctx.jid || msg?.key?.remoteJid;
    const quoted = msg?.message?.extendedTextMessage?.contextInfo?.quotedMessage;

    if (!jid) return;

    const mediaMessage =
      quoted?.imageMessage ||
      quoted?.videoMessage ||
      msg?.message?.imageMessage ||
      msg?.message?.videoMessage;

    if (!mediaMessage) {
      await sock.sendMessage(jid, {
        text: "🖼️ تصویر یا مختصر ویڈیو پر Reply کرکے `.s` لکھیں۔"
      }, { quoted: msg });
      return;
    }

    try {
      const sticker = await createSticker(sock, msg, {
        packname: "SHAHZAD MD",
        author: "Shahzad Zakhmi 007"
      });

      if (!sticker) {
        throw new Error("Sticker could not be generated.");
      }

      await sock.sendMessage(jid, {
        sticker,
        isAnimated: Boolean(mediaMessage.videoMessage)
      }, { quoted: msg });

    } catch (err) {
      console.error("[STICKER ERROR]", err?.message || err);

      await sock.sendMessage(jid, {
        text: `❌ اسٹیکر نہیں بن سکا: ${err.message}`
      }, { quoted: msg });
    }
  }
};
