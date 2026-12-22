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

const MAX_STICKER_BYTES = 950 * 1024;
const MAX_SOUND_BYTES = 950 * 1024;
const MAX_SOUND_SECONDS = 30;

function temp(ext) {
  return path.join(
    os.tmpdir(),
    `shahzad_${Date.now()}_${crypto.randomBytes(5).toString("hex")}.${ext}`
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
  if (!message) throw new Error("میڈیا میسج نہیں ملا۔");

  const stream = await downloadContentFromMessage(message, type);
  const chunks = [];

  for await (const chunk of stream) {
    chunks.push(Buffer.from(chunk));
  }

  const result = Buffer.concat(chunks);

  if (!result.length) {
    throw new Error("میڈیا خالی ہے یا ڈاؤنلوڈ نہیں ہوا۔");
  }

  return result;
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
    "sticker-pack-id": "com.shahzad.md.soundstickers",
    "sticker-pack-name": options.packname || "SHAHZAD MD",
    "sticker-pack-publisher": options.author || "Shahzad Zakhmi 007",
    emojis: options.emojis || ["🔊"]
  };

  const data = Buffer.from(JSON.stringify(json), "utf8");

  const header = Buffer.from([
    0x49, 0x49, 0x2a, 0x00, 0x08, 0x00, 0x00, 0x00,
    0x01, 0x00, 0x41, 0x57, 0x07, 0x00, 0x00, 0x00,
    0x00, 0x00, 0x16, 0x00, 0x00, 0x00
  ]);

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

async function makeAnimatedWebp(input, output, duration, fps, quality) {
  await runFfmpeg(input, output, cmd => {
    cmd
      .setStartTime(0)
      .setDuration(duration)
      .outputOptions([
        "-an",
        "-vf",
        `fps=${fps},scale=512:512:force_original_aspect_ratio=increase,crop=512:512,format=yuva420p`,
        "-c:v", "libwebp_anim",
        "-lossless", "0",
        "-quality", String(quality),
        "-compression_level", "6",
        "-loop", "0",
        "-vsync", "0",
        "-threads", "2"
      ]);
  });
}

async function makeOpusAudio(input, output, duration) {
  await runFfmpeg(input, output, cmd => {
    cmd
      .setStartTime(0)
      .setDuration(duration)
      .noVideo()
      .audioCodec("libopus")
      .audioBitrate("24k")
      .outputOptions([
        "-ac", "1",
        "-ar", "48000",
        "-application", "voip",
        "-vbr", "on",
        "-compression_level", "10",
        "-map_metadata", "-1"
      ]);
  });
}

async function videoBufferToSoundSticker(buffer, options = {}) {
  if (!Buffer.isBuffer(buffer) || !buffer.length) {
    throw new Error("درست ویڈیو فائل فراہم کریں۔");
  }

  const maxDuration = Math.min(
    MAX_SOUND_SECONDS,
    Math.max(1, Number(options.maxDurationSec) || MAX_SOUND_SECONDS)
  );

  const input = temp("mp4");
  const output = temp("webp");
  const audio = temp("ogg");

  fs.writeFileSync(input, buffer);

  try {
    let usedDuration = maxDuration;

    let stickerBuffer = null;

    const attempts = [
      { fps: 10, quality: 48 },
      { fps: 8, quality: 42 },
      { fps: 7, quality: 35 },
      { fps: 6, quality: 28 }
    ];

    while (!stickerBuffer && usedDuration >= 5) {
      for (const attempt of attempts) {
        await makeAnimatedWebp(
          input,
          output,
          usedDuration,
          attempt.fps,
          attempt.quality
        );

        const candidate = await addExifMetadata(
          fs.readFileSync(output),
          options
        );

        if (candidate.length <= MAX_STICKER_BYTES) {
          stickerBuffer = candidate;
          break;
        }
      }

      if (!stickerBuffer) {
        usedDuration = Math.max(0, usedDuration - 5);
      }
    }

    if (!stickerBuffer) {
      throw new Error(
        "ویڈیو WhatsApp اسٹیکر کی 1 MB حد میں نہیں آ سکی۔ چھوٹی ویڈیو آزمائیں۔"
      );
    }

    await makeOpusAudio(input, audio, usedDuration);

    const soundBuffer = fs.readFileSync(audio);

    if (!soundBuffer.length || soundBuffer.length > MAX_SOUND_BYTES) {
      throw new Error("آڈیو WhatsApp کی 1 MB حد سے بڑی ہے۔");
    }

    return {
      stickerBuffer,
      soundBuffer,
      soundMimetype: "audio/ogg; codecs=opus",
      durationSec: usedDuration,
      stickerBytes: stickerBuffer.length,
      soundBytes: soundBuffer.length
    };
  } finally {
    cleanup(input, output, audio);
  }
}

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
  MAX_STICKER_BYTES,
  MAX_SOUND_BYTES,
  MAX_SOUND_SECONDS,
  addExifMetadata,
  imageBufferToSticker,
  videoBufferToSoundSticker,
  createSticker,
  downloadMedia
};
