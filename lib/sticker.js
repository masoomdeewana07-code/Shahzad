const fs = require("fs");
const os = require("os");
const path = require("path");
const crypto = require("crypto");
const ffmpeg = require("fluent-ffmpeg");
const sharp = require("sharp");
const webp = require("node-webpmux");

let ffmpegStaticPath = "";
try {
  ffmpegStaticPath = require("ffmpeg-static");
} catch (_) {
  ffmpegStaticPath = "";
}

if (ffmpegStaticPath && fs.existsSync(ffmpegStaticPath)) {
  ffmpeg.setFfmpegPath(ffmpegStaticPath);
}

function makeTempPath(ext) {
  const name = `shahzad_${Date.now()}_${crypto.randomBytes(4).toString("hex")}.${ext}`;
  return path.join(os.tmpdir(), name);
}

function safeUnlink(filePath) {
  if (!filePath) return;
  try {
    if (fs.existsSync(filePath)) fs.unlinkSync(filePath);
  } catch (_) {}
}

function runFfmpeg(inputPath, outputPath, configureFn) {
  return new Promise((resolve, reject) => {
    const cmd = ffmpeg(inputPath);
    configureFn(cmd);
    cmd
      .output(outputPath)
      .on("end", () => resolve(outputPath))
      .on("error", (err) => reject(err))
      .run();
  });
}

async function addExifMetadata(webpBuffer, options = {}) {
  const packname = options.packname || "SHAHZAD MD";
  const author = options.author || "SHAHZAD JAKHMI";

  const img = new webp.Image();
  await img.load(webpBuffer);

  const json = {
    "sticker-pack-id": "com.shahzad.md.stickers",
    "sticker-pack-name": packname,
    "sticker-pack-publisher": author,
    emojis: options.emojis || ["🔊", "✨"]
  };

  const exifAttr = Buffer.from([
    0x49, 0x49, 0x2a, 0x00, 0x08, 0x00, 0x00, 0x00,
    0x01, 0x00, 0x41, 0x57, 0x07, 0x00, 0x00, 0x00,
    0x00, 0x00, 0x16, 0x00, 0x00, 0x00
  ]);

  const jsonBuff = Buffer.from(JSON.stringify(json), "utf-8");
  const exif = Buffer.concat([exifAttr, jsonBuff]);
  exif.writeUIntLE(jsonBuff.length, 14, 4);

  img.exif = exif;
  return img.save(null);
}

async function imageBufferToSticker(buffer, options = {}) {
  const rawWebp = await sharp(buffer)
    .resize(512, 512, {
      fit: "contain",
      background: { r: 0, g: 0, b: 0, alpha: 0 }
    })
    .webp({ quality: options.quality || 82 })
    .toBuffer();

  return addExifMetadata(rawWebp, options);
}

async function videoBufferToSoundSticker(videoBuffer, options = {}) {
  const maxDurationSec = options.maxDurationSec || 8;
  const soundDurationSec = options.soundDurationSec || 10;
  const fps = options.fps || 12;

  const inPath = makeTempPath("mp4");
  const outWebpPath = makeTempPath("webp");
  const outSoundPath = makeTempPath("ogg");
  const outMp3Path = makeTempPath("mp3");

  fs.writeFileSync(inPath, videoBuffer);

  try {
    await runFfmpeg(inPath, outWebpPath, (cmd) => {
      cmd
        .setStartTime(0)
        .setDuration(maxDurationSec)
        .outputOptions([
          "-vcodec", "libwebp",
          "-vf",
          `fps=${fps},scale=512:512:force_original_aspect_ratio=decrease,pad=512:512:(ow-iw)/2:(oh-ih)/2:color=0x00000000,setsar=1`,
          "-loop", "0",
          "-preset", "default",
          "-an",
          "-vsync", "0"
        ]);
    });

    let stickerBuffer = fs.readFileSync(outWebpPath);
    stickerBuffer = await addExifMetadata(stickerBuffer, options);

    let soundBuffer = null;
    try {
      await runFfmpeg(inPath, outSoundPath, (cmd) => {
        cmd
          .setStartTime(0)
          .setDuration(soundDurationSec)
          .noVideo()
          .audioCodec("libopus")
          .audioBitrate("48k")
          .outputOptions(["-ac", "1", "-ar", "48000"]);
      });
      soundBuffer = fs.readFileSync(outSoundPath);
    } catch (_) {
      try {
        await runFfmpeg(inPath, outMp3Path, (cmd) => {
          cmd
            .setStartTime(0)
            .setDuration(soundDurationSec)
            .noVideo()
            .audioCodec("libmp3lame")
            .audioBitrate("96k");
        });
        soundBuffer = fs.readFileSync(outMp3Path);
      } catch (_) {
        soundBuffer = null;
      }
    }

    return {
      stickerBuffer,
      soundBuffer,
      trimmedToSeconds: maxDurationSec
    };
  } finally {
    safeUnlink(inPath);
    safeUnlink(outWebpPath);
    safeUnlink(outSoundPath);
    safeUnlink(outMp3Path);
  }
}

module.exports = {
  addExifMetadata,
  imageBufferToSticker,
  videoBufferToSoundSticker
};
