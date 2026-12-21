const {
  findMediaNode,
  downloadMediaBuffer,
  videoToWebpSticker,
  imageToWebpSticker,
  extractSoundClip
} = require("../lib/mediaHelper");

module.exports = {
  name: "sticker",
  aliases: ["s", "simage", "ssticker", "soundsticker", "as"],
  category: "media",
  description: "Create image/video stickers and 30s sound stickers with fallback",

  async execute(sock, msg, ctx = {}) {
    const jid = ctx?.jid || msg?.key?.remoteJid;
    if (!jid) return;

    const cmd = String(ctx?.commandName || "sticker").toLowerCase();
    const isSoundMode = ["ssticker", "soundsticker", "as"].includes(cmd);

    const mediaInfo = findMediaNode(msg);
    if (!mediaInfo) {
      await sock.sendMessage(
        jid,
        { text: "تصویر، ویڈیو، یا آڈیو بھیجیں یا اس کو ریپلائی کر کے `.sticker` یا `.ssticker` لکھیں۔" },
        { quoted: msg }
      );
      return;
    }

    let rawBuffer;
    try {
      rawBuffer = await downloadMediaBuffer(mediaInfo);
    } catch (err) {
      await sock.sendMessage(jid, { text: `میڈیا ڈاؤن لوڈ نہیں ہو سکا: ${err?.message || err}` }, { quoted: msg });
      return;
    }

    if (!rawBuffer || !rawBuffer.length) {
      await sock.sendMessage(jid, { text: "خالی میڈیا موصول ہوا۔" }, { quoted: msg });
      return;
    }

    if (isSoundMode) {
      const soundBuf = await extractSoundClip(rawBuffer, mediaInfo.type === "video", 30).catch(() => null);
      let stickerBuf = null;

      if (mediaInfo.type === "video") {
        stickerBuf = await videoToWebpSticker(rawBuffer, 10).catch(() => null);
      } else if (mediaInfo.type === "image" || mediaInfo.type === "sticker") {
        stickerBuf = await imageToWebpSticker(rawBuffer).catch(() => null);
      }

      if (stickerBuf && soundBuf && soundBuf.length <= 1024 * 1024) {
        try {
          await sock.sendMessage(
            jid,
            { sticker: stickerBuf, sound: soundBuf, mimetype: "audio/ogg; codecs=opus" },
            { quoted: msg }
          );
          return;
        } catch (_) {
          // Fallback when client/Baileys does not accept combined sound sticker
        }
      }

      if (stickerBuf) {
        await sock.sendMessage(jid, { sticker: stickerBuf }, { quoted: msg });
      }
      if (soundBuf) {
        await sock.sendMessage(jid, { audio: soundBuf, mimetype: "audio/ogg; codecs=opus", ptt: false }, { quoted: msg });
      } else {
        await sock.sendMessage(jid, { text: "آڈیو/وائس نہیں نکل سکی (ffmpeg چیک کریں)۔" }, { quoted: msg });
      }
      return;
    }

    try {
      const webp =
        mediaInfo.type === "video"
          ? await videoToWebpSticker(rawBuffer, 10)
          : await imageToWebpSticker(rawBuffer);
      await sock.sendMessage(jid, { sticker: webp }, { quoted: msg });
    } catch (err) {
      await sock.sendMessage(jid, { text: `اسٹیکر نہیں بن سکا: ${err?.message || err}` }, { quoted: msg });
    }
  }
};
