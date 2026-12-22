
const {
  imageBufferToSticker,
  videoBufferToSoundSticker,
  downloadMedia
} = require("../../lib/sticker");

module.exports = {
  name: "sticker",
  aliases: ["s", "st"],
  category: "sticker",
  description: "Create image or animated video stickers",

  async execute(sock, msg, ctx = {}) {
    const jid = ctx.jid || msg?.key?.remoteJid;
    if (!jid) return;

    const quoted = msg?.message?.extendedTextMessage?.contextInfo?.quotedMessage;
    const content = quoted || msg?.message || {};
    const image = content.imageMessage;
    const video = content.videoMessage;

    if (!image && !video) {
      return sock.sendMessage(jid, {
        text: "🖼️ تصویر یا ویڈیو پر Reply کرکے `.s` لکھیں۔"
      }, { quoted: msg });
    }

    try {
      await sock.sendMessage(jid, {
        text: "⏳ SHAHZAD MD اسٹیکر بنا رہا ہے..."
      }, { quoted: msg });

      const options = {
        packname: "SHAHZAD MD",
        author: "Shahzad Zakhmi 007"
      };

      if (image) {
        const buffer = await downloadMedia(image, "image");
        const sticker = await imageBufferToSticker(buffer, options);

        await sock.sendMessage(jid, {
          sticker,
          mimetype: "image/webp"
        }, { quoted: msg });

        return;
      }

      const buffer = await downloadMedia(video, "video");
      const result = await videoBufferToSoundSticker(buffer, options);

      await sock.sendMessage(jid, {
        sticker: result.stickerBuffer,
        mimetype: "image/webp",
        isAnimated: true
      }, { quoted: msg });

      if (result.soundBuffer?.length) {
        await sock.sendMessage(jid, {
          audio: result.soundBuffer,
          mimetype: result.soundMimetype,
          ptt: result.soundMimetype.includes("opus")
        }, { quoted: msg });
      }

    } catch (err) {
      console.error("[STICKER ERROR]", err);

      await sock.sendMessage(jid, {
        text: `❌ اسٹیکر نہیں بن سکا:\n${err.message}`
      }, { quoted: msg });
    }
  }
};
