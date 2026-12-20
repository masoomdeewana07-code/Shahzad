const { execFile } = require("child_process");
const { promisify } = require("util");
const fs = require("fs");

const {
  tempPath,
  cleanup,
  ffmpeg
} = require("../../lib/media");

const {
  downloadTarget
} = require("../../handlers/media");

const {
  imageToWebp,
  addExif
} = require("../../lib/sticker");

module.exports = {
  name: "sticker",
  aliases: ["s", "st"],
  category: "stickers",

  async execute({ sock, msg, config }) {
    let input;
    let output;

    try {
      const media = await downloadTarget(msg);

      input = tempPath("mp4", "stickers");
      output = tempPath("webp", "stickers");

      if (media.type === "image") {
        const webpBuffer = await imageToWebp(
          media.buffer
        );

        fs.writeFileSync(input, webpBuffer);

      } else if (media.type === "video") {
        fs.writeFileSync(input, media.buffer);

        await ffmpeg([
          "-i", input,
          "-t", "6",
          "-vf",
          "fps=12,scale=512:512:force_original_aspect_ratio=decrease,pad=512:512:(ow-iw)/2:(oh-ih)/2:color=0x00000000",
          "-an",
          "-c:v", "libwebp",
          "-loop", "0",
          "-preset", "default",
          "-q:v", "60",
          output
        ], 90000);

      } else {
        throw new Error("Reply to an image or video.");
      }

      const buffer = fs.existsSync(output)
        ? fs.readFileSync(output)
        : fs.readFileSync(input);

      const sticker = await addExif(
        buffer,
        config.botName,
        config.ownerName
      );

      await sock.sendMessage(
        msg.key.remoteJid,
        { sticker },
        { quoted: msg }
      );

    } catch (err) {
      await sock.sendMessage(
        msg.key.remoteJid,
        { text: `Sticker Error: ${err.message}` },
        { quoted: msg }
      );
    } finally {
      cleanup(input, output);
    }
  }
};
