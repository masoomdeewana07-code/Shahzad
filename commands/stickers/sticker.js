const fs = require("fs");
const path = require("path");
const defaultConfig = require("../../config");

function loadStickerLib() {
  const candidates = [
    "../../lib/sticker",
    "../../lib/sticker.js",
    path.join(process.cwd(), "lib/sticker")
  ];

  for (const candidate of candidates) {
    try {
      if (candidate.startsWith("/") || /^[A-Za-z]:\\/.test(candidate)) {
        if (fs.existsSync(`${candidate}.js`) || fs.existsSync(candidate)) {
          return require(candidate);
        }
      } else {
        return require(candidate);
      }
    } catch (_) {
      // Try next path
    }
  }

  return require("../../lib/sticker");
}

const {
  imageBufferToSticker,
  videoBufferToSoundSticker
} = loadStickerLib();

module.exports = {
  name: "ssticker",
  aliases: ["soundsticker", "ss"],
  category: "sticker",
  description: "Convert image or video (trimmed) into sticker + companion audio",

  async execute(sock, msg, ctx = {}) {
    const jid = ctx?.jid || msg?.key?.remoteJid;
    const media = ctx?.media || ctx?.quotedMedia || null;
    const downloadMedia = typeof ctx?.downloadMedia === "function" ? ctx.downloadMedia : null;
    const cfg = ctx?.config || defaultConfig;

    if (!sock || !jid) return;

    if (!media || !["image", "video"].includes(media.type)) {
      await sock.sendMessage(
        jid,
        {
          text:
            "Kisi *image* ya *video* ko reply karke `.ssticker` likhein.\n" +
            "Note: 25–30s video ko sticker ke liye pehle 8s clip mein trim kiya jata hai aur audio saath bheja jata hai."
        },
        { quoted: msg }
      );
      return;
    }

    if (!downloadMedia) {
      await sock.sendMessage(
        jid,
        { text: "Media downloader unavailable in this context. Please try again." },
        { quoted: msg }
      );
      return;
    }

    const buffer = await downloadMedia();
    if (!buffer || !Buffer.isBuffer(buffer) || buffer.length === 0) {
      await sock.sendMessage(
        jid,
        { text: "Media download failed or file is empty." },
        { quoted: msg }
      );
      return;
    }

    const packname = cfg?.botName || "SHAHZAD MD";
    const author = cfg?.ownerName || "SHAHZAD JAKHMI";

    if (media.type === "image") {
      const sticker = await imageBufferToSticker(buffer, {
        packname,
        author
      });

      await sock.sendMessage(jid, { sticker }, { quoted: msg });
      return;
    }

    const { stickerBuffer, soundBuffer, trimmedToSeconds } =
      await videoBufferToSoundSticker(buffer, {
        packname,
        author,
        maxDurationSec: 8,
        soundDurationSec: 10
      });

    const stickerPayload = { sticker: stickerBuffer };
    if (soundBuffer) {
      // Compatible with newer Baileys builds that accept `sound` on stickers; ignored safely if unsupported
      stickerPayload.sound = soundBuffer;
    }

    await sock.sendMessage(jid, stickerPayload, { quoted: msg });

    if (soundBuffer) {
      try {
        await sock.sendMessage(
          jid,
          {
            audio: soundBuffer,
            mimetype: "audio/ogg; codecs=opus",
            ptt: false
          },
          { quoted: msg }
        );
      } catch (audioErr) {
        console.warn("[SSTICKER] Companion audio send failed:", audioErr?.message || audioErr);
      }
    }

    await sock.sendMessage(
      jid,
      {
        text:
          `Sticker ready (first ${trimmedToSeconds}s trimmed for WhatsApp limits). ` +
          `Agar aapke WhatsApp mein native speaker-sticker ayi ho to sound saath attach hai, warna upar wali audio clip sun lein.`
      },
      { quoted: msg }
    );
  }
};
