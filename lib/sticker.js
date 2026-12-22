
const fs = require("fs");
const os = require("os");
const path = require("path");
const crypto = require("crypto");
const ffmpeg = require("fluent-ffmpeg");
const sharp = require("sharp");
const webp = require("node-webpmux");
const { downloadContentFromMessage } = require("@whiskeysockets/baileys");

try {
  const bin = require("ffmpeg-static");
  if (bin && fs.existsSync(bin)) ffmpeg.setFfmpegPath(bin);
} catch (_) {}

function temp(ext) {
  return path.join(
    os.tmpdir(),
    `shahzad_${Date.now()}_${crypto.randomBytes(4).toString("hex")}.${ext}`
  );
}

function cleanup(...files) {
  for (const file of files) {
    try {
      if (file && fs.existsSync(file)) fs.unlinkSync(file);
    } catch (_) {}
  }
}

async function downloadMedia(message, type) {
  const stream = await downloadContentFromMessage(message, type);
  const chunks = [];
  for await (const chunk of stream) chunks.push(chunk);
  return Buffer.concat(chunks);
}

function runFfmpeg(input, output, options) {
  return new Promise((resolve, reject) => {
    const command = ffmpeg(input);
    options(command);
    command
      .output(output)
      .on("end", () => resolve(output))
      .on("error", reject)
      .run();
  });
}

async function addExifMetadata(buffer, options = {}) {
  const img = new webp.Image();
  await img.load(buffer);

  const json = {
    "sticker-pack-id": "com.shahzad.md.stickers",
    "sticker-pack-name": options.packname || "SHAHZAD MD",
    "sticker-pack-publisher": options.author || "Shahzad Zakhmi 007",
    emojis: options.emojis || ["✨"]
  };

  const header = Buffer.from([
    0x49, 0x49, 0x2a, 0x00, 0x08, 0x00, 0x00, 0x00,
    0x01, 0x00, 0x41, 0x57, 0x07, 0x00, 0x00, 0x00,
    0x00, 0x00, 0x16, 0x00, 0x00, 0x00
  ]);

  const data = Buffer.from(JSON.stringify(json), "utf8");
  const exif = Buffer.concat([header, data]);
  exif.writeUIntLE(data.length, 14, 4);

  img.exif = exif;
  return img.save(null);
}

async function imageBufferToSticker(buffer, options = {}) {
  const result = await sharp(buffer)
    .rotate()
    .resize(512, 512, {
      fit: "contain",
      background: { r: 0, g: 0, b: 0, alpha: 0 }
    })
    .webp({ quality: options.quality || 82 })
    .toBuffer();

  return addExifMetadata(result, options);
}

async function videoBufferToSoundSticker(buffer, options = {}) {
  const input = temp("mp4");
  const output = temp("webp");
  const audio = temp("ogg");
  const mp3 = temp("mp3");

  fs.writeFileSync(input, buffer);

  try {
    await runFfmpeg(input, output, cmd => {
      cmd
        .setStartTime(0)
        .setDuration(options.maxDurationSec || 8)
        .outputOptions([
          "-an",
          "-vf",
          "fps=12,scale=512:512:force_original_aspect_ratio=decrease,pad=512:512:(ow-iw)/2:(oh-ih)/2:color=0x00000000,format=yuva420p",
          "-c:v", "libwebp",
          "-quality", "55",
          "-compression_level", "6",
          "-loop", "0",
          "-vsync", "0"
        ]);
    });

    const stickerBuffer = await addExifMetadata(
      fs.readFileSync(output),
      options
    );

    let soundBuffer = null;
    let soundMimetype = "audio/ogg; codecs=opus";

    try {
      await runFfmpeg(input, audio, cmd => {
        cmd
          .setStartTime(0)
          .setDuration(options.soundDurationSec || 10)
          .noVideo()
          .audioCodec("libopus")
          .audioBitrate("48k")
          .outputOptions(["-ac", "1", "-ar", "48000"]);
      });
      soundBuffer = fs.readFileSync(audio);
    } catch (_) {
      try {
        await runFfmpeg(input, mp3, cmd => {
          cmd
            .setStartTime(0)
            .setDuration(options.soundDurationSec || 10)
            .noVideo()
            .audioCodec("libmp3lame")
            .audioBitrate("96k");
        });
        soundBuffer = fs.readFileSync(mp3);
        soundMimetype = "audio/mpeg";
      } catch (_) {}
    }

    return { stickerBuffer, soundBuffer, soundMimetype };
  } finally {
    cleanup(input, output, audio, mp3);
  }
}

// Compatibility function: older commands can still call createSticker().
async function createSticker(sock, msg, options = {}) {
  const quoted = msg?.message?.extendedTextMessage?.contextInfo?.quotedMessage;
  const content = quoted || msg?.message || {};

  const image = content.imageMessage;
  const video = content.videoMessage;

  if (image) {
    const buffer = await downloadMedia(image, "image");
    return imageBufferToSticker(buffer, options);
  }

  if (video) {
    const buffer = await downloadMedia(video, "video");
    const result = await videoBufferToSoundSticker(buffer, options);
    return result.stickerBuffer;
  }

  throw new Error("تصویر یا ویڈیو نہیں ملی۔");
}

module.exports = {
  addExifMetadata,
  imageBufferToSticker,
  videoBufferToSoundSticker,
  createSticker,
  downloadMedia
};
