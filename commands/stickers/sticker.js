const { execFile } = require("child_process");
const fs = require("fs");
const os = require("os");
const path = require("path");
const { promisify } = require("util");
const sharp = require("sharp");

const execFileAsync = promisify(execFile);

function getMediaTarget(msg) {
  const quoted = msg.message?.extendedTextMessage?.contextInfo?.quotedMessage;
  const src = quoted || msg.message || {};
  if (src.imageMessage) return { kind: "image", node: src.imageMessage };
  if (src.videoMessage) return { kind: "video", node: src.videoMessage };
  return null;
}

module.exports = {
  name: "sticker",
  aliases: ["s", "tosticker"],
  category: "stickers",
  async execute({ sock, msg, runtime, config = {} }) {
    const jid = msg.key.remoteJid;
    const target = getMediaTarget(msg);

    if (!target) {
      await sock.sendMessage(
        jid,
        { text: `تصویر یا ویڈیو پر ریپلائی کر کے ${runtime?.prefix || "."}sticker لکھیں۔` },
        { quoted: msg }
      );
      return;
    }

    const id = `${Date.now()}_${Math.random().toString(36).slice(2)}`;
    const inputPath = path.join(os.tmpdir(), `in_${id}.${target.kind === "image" ? "jpg" : "mp4"}`);
    const outputPath = path.join(os.tmpdir(), `out_${id}.webp`);

    try {
      const { downloadContentFromMessage } = require("@whiskeysockets/baileys");
      const stream = await downloadContentFromMessage(target.node, target.kind);
      const chunks = [];
      for await (const chunk of stream) chunks.push(chunk);
      const buffer = Buffer.concat(chunks);

      if (target.kind === "image") {
        const webpBuf = await sharp(buffer)
          .resize(512, 512, { fit: "contain", background: { r: 0, g: 0, b: 0, alpha: 0 } })
          .webp({ quality: 80 })
          .toBuffer();
        fs.writeFileSync(outputPath, webpBuf);
      } else {
        fs.writeFileSync(inputPath, buffer);
        await execFileAsync("ffmpeg", [
          "-y",
          "-i",
          inputPath,
          "-t",
          "8",
          "-vf",
          "scale=512:512:force_original_aspect_ratio=decrease,fps=12,pad=512:512:(ow-iw)/2:(oh-ih)/2:color=0x00000000",
          "-vcodec",
          "libwebp",
          "-loop",
          "0",
          "-an",
          outputPath,
        ]);
      }

      const packname = process.env.BOT_NAME || config.botName || "SHAHZAD MD";
      const author = process.env.OWNER_NAME || config.ownerName || "SHAHZAD JAKHMI";

      await sock.sendMessage(
        jid,
        {
          sticker: fs.readFileSync(outputPath),
          packname,
          author,
        },
        { quoted: msg }
      );
    } catch (err) {
      await sock.sendMessage(jid, { text: `Sticker error: ${err.message}` }, { quoted: msg });
    } finally {
      for (const f of [inputPath, outputPath]) {
        if (fs.existsSync(f)) fs.unlinkSync(f);
      }
    }
  },
};
