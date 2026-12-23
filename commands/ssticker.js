
const {
  videoBufferToSoundSticker,
  downloadMedia,
  MAX_SOUND_SECONDS
} = require("../lib/sticker");

module.exports = {
  name: "ssticker",
  aliases: ["soundsticker", "sclip", "as", "ss", "speaker"],
  category: "stickers",
  description: "Create sound sticker from video",

  async execute(sock, msg, ctx = {}) {
    const jid = ctx.jid || msg?.key?.remoteJid;
    if (!jid) return;

    const quoted =
      msg?.message?.extendedTextMessage?.contextInfo?.quotedMessage ||
      msg?.message?.imageMessage?.contextInfo?.quotedMessage ||
      msg?.message?.videoMessage?.contextInfo?.quotedMessage;

    const current = msg?.message?.videoMessage;
    const video = current || quoted?.videoMessage;

    if (!video) {
      return sock.sendMessage(jid, {
        text: "🎬 ویڈیو پر Reply کرکے .ssticker لکھیں۔"
      }, { quoted: msg });
    }

    if (jid === "status@broadcast" || jid.endsWith("@newsletter")) {
      return sock.sendMessage(jid, {
        text: "یہ کمانڈ عام چیٹ یا گروپ میں استعمال کریں۔"
      }, { quoted: msg });
    }

    let stage = "ویڈیو ڈاؤنلوڈ";

    try {
      await sock.sendMessage(jid, {
        text: "🎞️ Sound Sticker تیار ہو رہا ہے..."
      }, { quoted: msg });

      console.log("[SSTICKER] Starting download");

      const buffer = await downloadMedia(video, "video");

      if (!buffer?.length) {
        throw new Error("ویڈیو ڈاؤنلوڈ نہیں ہوئی۔");
      }

      console.log("[SSTICKER] Downloaded:", buffer.length);

      stage = "ویڈیو کنورژن";

      const result = await videoBufferToSoundSticker(buffer, {
        packname: "SHAHZAD MD",
        author: "Shahzad Zakhmi 007",
        maxDurationSec: Math.min(MAX_SOUND_SECONDS, 15),
        emojis: ["🔊"]
      });

      console.log("[SSTICKER] Converted:", {
        stickerBytes: result.stickerBuffer?.length,
        soundBytes: result.soundBuffer?.length,
        duration: result.durationSec
      });

      stage = "WhatsApp پر بھیجنا";

      await sock.sendMessage(jid, {
        sticker: result.stickerBuffer,
        sound: result.soundBuffer,
        isAnimated: true
      }, { quoted: msg });

      console.log("[SSTICKER] Sent successfully");

    } catch (err) {
      console.error(`[SSTICKER ERROR: ${stage}]`, err?.stack || err);

      await sock.sendMessage(jid, {
        text: `❌ Sound Sticker ناکام ہوگیا۔\nمرحلہ: ${stage}\nوجہ: ${err?.message || "نامعلوم خرابی"}`
      }, { quoted: msg }).catch(() => {});
    }
  }
};
