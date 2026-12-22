const {
  videoBufferToSoundSticker,
  downloadMedia,
  MAX_SOUND_SECONDS
} = require("../lib/sticker");

module.exports = {
  name: "ssticker",
  aliases: ["soundsticker", "sclip", "as", "ss", "speaker"],
  category: "stickers",
  description: "Create a native WhatsApp animated sound sticker from a video",

  async execute(sock, msg, ctx = {}) {
    const jid = ctx.jid || msg?.key?.remoteJid;
    if (!jid) return;

    const quoted =
      msg?.message?.extendedTextMessage?.contextInfo?.quotedMessage ||
      msg?.message?.imageMessage?.contextInfo?.quotedMessage ||
      msg?.message?.videoMessage?.contextInfo?.quotedMessage;

    const currentVideo = msg?.message?.videoMessage;
    const video = currentVideo || quoted?.videoMessage;

    if (!video) {
      return sock.sendMessage(
        jid,
        {
          text: "🎬 ویڈیو بھیج کر `.ssticker` لکھیں یا ویڈیو پر Reply کرکے `.ssticker` لکھیں۔\n🔊 ویڈیو کی آواز بھی اسی Sound Sticker میں شامل ہوگی۔"
        },
        { quoted: msg }
      );
    }

    if (jid === "status@broadcast" || jid.endsWith("@newsletter")) {
      return sock.sendMessage(
        jid,
        { text: "Sound Sticker صرف عام چیٹ یا گروپ میں بھیجا جا سکتا ہے۔" },
        { quoted: msg }
      );
    }

    try {
      await sock.sendMessage(
        jid,
        {
          text: "🎞️ ویڈیو سے اصل Sound Sticker تیار ہو رہا ہے۔ براہِ کرم انتظار کریں..."
        },
        { quoted: msg }
      );

      const buffer = await downloadMedia(video, "video");

      if (!buffer?.length) {
        throw new Error("ویڈیو ڈاؤنلوڈ نہیں ہو سکی۔");
      }

      const result = await videoBufferToSoundSticker(buffer, {
        packname: "SHAHZAD MD",
        author: "Shahzad Zakhmi 007",
        maxDurationSec: MAX_SOUND_SECONDS,
        emojis: ["🔊"]
      });

      await sock.sendMessage(
        jid,
        {
          sticker: result.stickerBuffer,
          sound: result.soundBuffer,
          isAnimated: true
        },
        { quoted: msg }
      );

      if (result.durationSec < MAX_SOUND_SECONDS) {
        await sock.sendMessage(
          jid,
          {
            text: `✅ Sound Sticker تیار ہے۔ فائل سائز کی حد کے باعث دورانیہ ${result.durationSec} سیکنڈ رکھا گیا۔`
          },
          { quoted: msg }
        );
      }
    } catch (err) {
      console.error("[SSTICKER ERROR]", err?.stack || err);

      await sock.sendMessage(
        jid,
        {
          text: `❌ Sound Sticker نہیں بن سکا:\n${err?.message || "نامعلوم خرابی"}`
        },
        { quoted: msg }
      ).catch(() => {});
    }
  }
};
