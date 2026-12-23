const fs = require("fs");
const path = require("path");
const os = require("os");
const { execFile } = require("child_process");
const { promisify } = require("util");
const axios = require("axios");
const { downloadContentFromMessage } = require("@whiskeysockets/baileys");

const execFileAsync = promisify(execFile);

const MAX_DOWNLOAD_SIZE = 64 * 1024 * 1024;
const MAX_STICKER_SECONDS = 10;

function getFfmpegBinary() {
  try {
    return require("ffmpeg-static") || "ffmpeg";
  } catch {
    return "ffmpeg";
  }
}

async function runCmd(binary, args, options = {}) {
  return execFileAsync(binary, args, {
    windowsHide: true,
    maxBuffer: 10 * 1024 * 1024,
    timeout: 120000,
    ...options
  });
}

// Nested / View Once / Ephemeral wrappers کھولنے کے لیے
function unwrapViewOnce(message) {
  let current = message;

  for (let i = 0; i < 5 && current; i++) {
    if (current.viewOnceMessage?.message) {
      current = current.viewOnceMessage.message;
      continue;
    }

    if (current.viewOnceMessageV2?.message) {
      current = current.viewOnceMessageV2.message;
      continue;
    }

    if (current.viewOnceMessageV2Extension?.message) {
      current = current.viewOnceMessageV2Extension.message;
      continue;
    }

    if (current.ephemeralMessage?.message) {
      current = current.ephemeralMessage.message;
      continue;
    }

    if (current.documentWithCaptionMessage?.message) {
      current = current.documentWithCaptionMessage.message;
      continue;
    }

    break;
  }

  return current;
}

function unwrapQuotedMessage(msg, options = {}) {
  const allowViewOnce = Boolean(options?.allowViewOnce);
  const message = msg?.message || msg;
  const context =
    message?.extendedTextMessage?.contextInfo ||
    message?.imageMessage?.contextInfo ||
    message?.videoMessage?.contextInfo ||
    message?.audioMessage?.contextInfo ||
    message?.documentMessage?.contextInfo;

  const quoted = context?.quotedMessage;

  if (!quoted) return null;

  const hasViewOnce =
    Boolean(quoted.viewOnceMessage) ||
    Boolean(quoted.viewOnceMessageV2) ||
    Boolean(quoted.viewOnceMessageV2Extension);

  if (hasViewOnce && !allowViewOnce) return null;

  return unwrapViewOnce(quoted);
}

function findMediaNode(message) {
  if (!message) return null;

  const mediaTypes = [
    ["imageMessage", "image"],
    ["videoMessage", "video"],
    ["audioMessage", "audio"],
    ["stickerMessage", "sticker"]
  ];

  for (const [key, type] of mediaTypes) {
    if (message[key]) {
      return {
        type,
        node: message[key]
      };
    }
  }

  return null;
}

async function downloadMediaBuffer(mediaNode, mediaType) {
  if (!mediaNode) {
    throw new Error("Media message نہیں ملی۔");
  }

  const stream = await downloadContentFromMessage(
    mediaNode,
    mediaType
  );

  const chunks = [];
  let total = 0;

  for await (const chunk of stream) {
    total += chunk.length;

    if (total > MAX_DOWNLOAD_SIZE) {
      throw new Error("Media فائل 64 MB سے بڑی ہے۔");
    }

    chunks.push(chunk);
  }

  return Buffer.concat(chunks);
}

async function imageToWebpSticker(inputBuffer) {
  if (!Buffer.isBuffer(inputBuffer) || !inputBuffer.length) {
    throw new Error("تصویر درست نہیں ہے۔");
  }

  const sharp = require("sharp");

  return sharp(inputBuffer)
    .rotate()
    .resize(512, 512, {
      fit: "contain",
      background: {
        r: 0,
        g: 0,
        b: 0,
        alpha: 0
      }
    })
    .webp({
      quality: 65,
      effort: 6
    })
    .toBuffer();
}

async function videoToWebpSticker(
  inputBuffer,
  maxSeconds = 8
) {
  if (!Buffer.isBuffer(inputBuffer) || !inputBuffer.length) {
    throw new Error("Video درست نہیں ہے۔");
  }

  const duration = Math.min(
    Math.max(Number(maxSeconds) || 8, 1),
    MAX_STICKER_SECONDS
  );

  const tempDir = fs.mkdtempSync(
    path.join(os.tmpdir(), "shahzad-sticker-")
  );

  const inputPath = path.join(tempDir, "input.mp4");
  const outputPath = path.join(tempDir, "output.webp");

  try {
    fs.writeFileSync(inputPath, inputBuffer);

    const ffmpeg = getFfmpegBinary();

    const args = [
      "-y",
      "-i", inputPath,
      "-t", String(duration),
      "-an",
      "-vf",
      "fps=12,scale=320:320:force_original_aspect_ratio=decrease,pad=320:320:(ow-iw)/2:(oh-ih)/2:color=0x00000000,format=yuva420p",
      "-loop", "0",
      "-preset", "default",
      "-quality", "55",
      "-compression_level", "6",
      outputPath
    ];

    await runCmd(ffmpeg, args);

    const output = fs.readFileSync(outputPath);

    if (!output.length) {
      throw new Error("Animated sticker تیار نہیں ہوا۔");
    }

    if (output.length > 1024 * 1024) {
      throw new Error("Sticker ایک MB سے بڑا ہے۔ چھوٹی ویڈیو استعمال کریں۔");
    }

    return output;
  } finally {
    fs.rmSync(tempDir, {
      recursive: true,
      force: true
    });
  }
}

async function extractSoundClip(
  inputBuffer,
  maxSeconds = 30
) {
  if (!Buffer.isBuffer(inputBuffer) || !inputBuffer.length) {
    throw new Error("Audio درست نہیں ہے۔");
  }

  const duration = Math.min(
    Math.max(Number(maxSeconds) || 30, 1),
    30
  );

  const tempDir = fs.mkdtempSync(
    path.join(os.tmpdir(), "shahzad-audio-")
  );

  const inputPath = path.join(tempDir, "input");
  const outputPath = path.join(tempDir, "output.ogg");

  try {
    fs.writeFileSync(inputPath, inputBuffer);

    await runCmd(getFfmpegBinary(), [
      "-y",
      "-i", inputPath,
      "-t", String(duration),
      "-vn",
      "-c:a", "libopus",
      "-b:a", "48k",
      "-vbr", "on",
      outputPath
    ]);

    const output = fs.readFileSync(outputPath);

    if (!output.length) {
      throw new Error("Audio convert نہیں ہو سکی۔");
    }

    return output;
  } finally {
    fs.rmSync(tempDir, {
      recursive: true,
      force: true
    });
  }
}

async function fetchJson(url, timeout = 30000) {
  if (!/^https?:\/\//i.test(String(url))) {
    throw new Error("API URL درست نہیں ہے۔");
  }

  const response = await axios.get(url, {
    timeout,
    responseType: "json",
    maxContentLength: MAX_DOWNLOAD_SIZE,
    maxBodyLength: MAX_DOWNLOAD_SIZE
  });

  return response.data;
}

async function fetchBuffer(url, timeout = 60000) {
  if (!/^https?:\/\//i.test(String(url))) {
    throw new Error("Download URL درست نہیں ہے۔");
  }

  const response = await axios.get(url, {
    timeout,
    responseType: "arraybuffer",
    maxContentLength: MAX_DOWNLOAD_SIZE,
    maxBodyLength: MAX_DOWNLOAD_SIZE,
    maxRedirects: 5
  });

  const buffer = Buffer.from(response.data);

  if (!buffer.length) {
    throw new Error("Download فائل خالی ہے۔");
  }

  if (buffer.length > MAX_DOWNLOAD_SIZE) {
    throw new Error("فائل 64 MB سے بڑی ہے۔");
  }

  return buffer;
}

module.exports = {
  getFfmpegBinary,
  runCmd,
  unwrapViewOnce,
  unwrapQuotedMessage,
  findMediaNode,
  downloadMediaBuffer,
  imageToWebpSticker,
  videoToWebpSticker,
  extractSoundClip,
  fetchJson,
  fetchBuffer
};
