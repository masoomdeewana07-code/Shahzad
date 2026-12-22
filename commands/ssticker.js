const {
  videoBufferToSoundSticker,
  downloadMedia
} = require("../lib/sticker");

module.exports = {
  name: "ssticker",
  aliases: ["soundsticker", "sclip", "as"],
  category: "stickers",
  description: "Animated sticker with separate voice audio",

  async execute(sock, msg, ctx = {}) {
    const jid = ctx.jid || msg?.key?.remoteJid;
    if (!jid) return;

    const quoted =
      msg?.message?.extendedTextMessage?.contextInfo?.quotedMessage;

    const video = quoted?.videoMessage;

    if (!video) {
      return sock.sendMessage(
        jid,
        {
          text: "🎬 ویڈیو پر Reply کرکے `.ssticker` لکھیں۔"
        },
        { quoted: msg }
      );
    }

    try {
      await sock.sendMessage(
        jid,
        {
          text: "🎞️ Animated Sound Sticker تیار ہو رہا ہے..."
        },
        { quoted: msg }
      );

      const buffer = await downloadMedia(video, "video");

      if (!buffer || !buffer.length) {
        throw new Error("ویڈیو خالی ہے۔");
      }

      const result = await videoBufferToSoundSticker(
        buffer,
        {
          packname: "SHAHZAD MD",
          author: "Shahzad Zakhmi 007",
          maxDurationSec: 8,
          soundDurationSec: 10
        }
      );

      await sock.sendMessage(
        jid,
        {
          sticker: result.stickerBuffer,
          mimetype: "image/webp",
          isAnimated: true
        },
        { quoted: msg }
      );

      if (result.soundBuffer?.length) {
        await sock.sendMessage(
          jid,
          {
            audio: result.soundBuffer,
            mimetype: result.soundMimetype,
            ptt: result.soundMimetype.includes("opus")
          },
          { quoted: msg }
        );
      } else {
        await sock.sendMessage(
          jid,
          {
            text: "⚠️ اسٹیکر بن گیا، لیکن ویڈیو کی آواز تیار نہیں ہو سکی۔"
          },
          { quoted: msg }
        );
      }

    } catch (err) {
      console.error("[SSTICKER ERROR]", err);

      await sock.sendMessage(
        jid,
        {
          text: `❌ Sound Sticker نہیں بن سکا:\n${err.message}`
        },
        { quoted: msg }
      );
    }
  }
};
