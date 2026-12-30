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
  const timeoutMs = typeof options === "number" ? options : options.timeout || 120000;
  const extra = typeof options === "object" ? options : {};

  const result = await execFileAsync(binary, args, {
    windowsHide: true,
    maxBuffer: 20 * 1024 * 1024,
    timeout: timeoutMs,
    ...extra
  });

  return { stdout: result.stdout, stderr: result.stderr };
}

function unwrapViewOnce(message) {
  let current = message;
  const seen = new Set();

  for (let i = 0; i < 8 && current && typeof current === "object"; i++) {
    if (seen.has(current)) break;
    seen.add(current);

    for (const key of [
      "viewOnceMessage",
      "viewOnceMessageV2",
      "viewOnceMessageV2Extension",
      "ephemeralMessage",
      "documentWithCaptionMessage",
      "editedMessage",
      "associatedChildMessage"
    ]) {
      if (current[key]?.message) {
        current = current[key].message;
        break;
      }
    }
    break;
  }

  return current;
}

function extractContextInfo(msg) {
  const message = msg?.message || msg || {};
  return (
    message?.extendedTextMessage?.contextInfo ||
    message?.imageMessage?.contextInfo ||
    message?.videoMessage?.contextInfo ||
    message?.audioMessage?.contextInfo ||
    message?.stickerMessage?.contextInfo ||
    message?.documentMessage?.contextInfo ||
    message?.ephemeralMessage?.message?.extendedTextMessage?.contextInfo ||
    null
  );
}

function unwrapQuotedMessage(msg, options = {}) {
  const allowViewOnce = options?.allowViewOnce !== false;
  const ctx = extractContextInfo(msg);
  const quoted = ctx?.quotedMessage;

  if (!quoted) {
    return options?.fallbackOwn ? unwrapViewOnce(msg?.message || msg || {}) : null;
  }

  const hasViewOnce = Boolean(
    quoted.viewOnceMessage ||
    quoted.viewOnceMessageV2 ||
    quoted.viewOnceMessageV2Extension
  );

  if (hasViewOnce && !allowViewOnce) return null;
  return unwrapViewOnce(quoted);
}

function getQuotedOrOwn(msg) {
  return unwrapQuotedMessage(msg, { allowViewOnce: true }) || unwrapViewOnce(msg?.message || msg || {});
}

function findMediaNode(msgOrMessage) {
  const isFullMsg = Boolean(msgOrMessage?.message && msgOrMessage?.key);
  const sources = isFullMsg
    ? [
        unwrapViewOnce(msgOrMessage.message),
        unwrapQuotedMessage(msgOrMessage, { allowViewOnce: true })
      ].filter(Boolean)
    : [unwrapViewOnce(msgOrMessage)].filter(Boolean);

  const mediaTypes = [
    ["imageMessage", "image"],
    ["videoMessage", "video"],
    ["audioMessage", "audio"],
    ["stickerMessage", "sticker"]
  ];

  for (const m of sources) {
    for (const [key, type] of mediaTypes) {
      if (m[key]) return { type, node: m[key] };
    }
    if (m.documentMessage && /^(image|video|audio)\//i.test(m.documentMessage.mimetype || "")) {
      return { type: m.documentMessage.mimetype.split("/")[0], node: m.documentMessage };
    }
  }

  return null;
}

async function downloadMediaBuffer(mediaNodeOrInfo, mediaType) {
  const node = mediaNodeOrInfo?.node || mediaNodeOrInfo;
  const type = mediaNodeOrInfo?.type || mediaType;
  if (!node || !type) throw new Error("Media message not found.");

  const stream = await downloadContentFromMessage(node, type);
  const chunks = [];
  let total = 0;

  for await (const chunk of stream) {
    total += chunk.length;
    if (total > MAX_DOWNLOAD_SIZE) throw new Error("Media file exceeds 64 MB limit.");
    chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk));
  }
  return Buffer.concat(chunks);
}

async function downloadWaMedia(node, type) {
  return downloadMediaBuffer(node, type);
}

async function imageToWebpSticker(inputBuffer) {
  if (!Buffer.isBuffer(inputBuffer) || !inputBuffer.length) throw new Error("Invalid image buffer.");
  const sharp = require("sharp");
  return sharp(inputBuffer)
    .rotate()
    .resize(512, 512, { fit: "contain", background: { r: 0, g: 0, b: 0, alpha: 0 } })
    .webp({ quality: 65, effort: 6 })
    .toBuffer();
}

async function videoToWebpSticker(inputBuffer, maxSeconds = 8) {
  if (!Buffer.isBuffer(inputBuffer) || !inputBuffer.length) throw new Error("Invalid video buffer.");
  const duration = Math.min(Math.max(Number(maxSeconds) || 8, 1), MAX_STICKER_SECONDS);
  const tempDir = fs.mkdtempSync(path.join(os.tmpdir(), "shahzad-sticker-"));
  const inputPath = path.join(tempDir, "input.mp4");
  const outputPath = path.join(tempDir, "output.webp");

  try {
    fs.writeFileSync(inputPath, inputBuffer);
    await runCmd(getFfmpegBinary(), [
      "-y", "-i", inputPath, "-t", String(duration), "-an",
      "-vf", "fps=12,scale=320:320:force_original_aspect_ratio=decrease,pad=320:320:(ow-iw)/2:(oh-ih)/2:color=0x00000000,format=yuva420p",
      "-loop", "0", "-preset", "default", "-quality", "55", "-compression_level", "6",
      outputPath
    ]);
    const output = fs.readFileSync(outputPath);
    if (!output.length) throw new Error("Animated sticker output is empty.");
    if (output.length > 1024 * 1024) throw new Error("Sticker exceeds 1 MB.");
    return output;
  } finally {
    fs.rmSync(tempDir, { recursive: true, force: true });
  }
}

async function extractSoundClip(inputBuffer, secondArg = 30, thirdArg = 30) {
  if (!Buffer.isBuffer(inputBuffer) || !inputBuffer.length) throw new Error("Invalid audio/video buffer.");
  const maxSeconds = typeof secondArg === "boolean" ? Number(thirdArg) || 30 : Number(secondArg) || 30;
  const duration = Math.min(Math.max(maxSeconds, 1), 30);
  const tempDir = fs.mkdtempSync(path.join(os.tmpdir(), "shahzad-audio-"));
  const inputPath = path.join(tempDir, "input");
  const outputPath = path.join(tempDir, "output.ogg");

  try {
    fs.writeFileSync(inputPath, inputBuffer);
    await runCmd(getFfmpegBinary(), [
      "-y", "-i", inputPath, "-t", String(duration), "-vn",
      "-c:a", "libopus", "-b:a", "48k", "-vbr", "on", "-ac", "1", "-ar", "48000",
      outputPath
    ]);
    const output = fs.readFileSync(outputPath);
    if (!output.length) throw new Error("Audio conversion failed.");
    return output;
  } finally {
    fs.rmSync(tempDir, { recursive: true, force: true });
  }
}

async function fetchJson(url, timeout = 30000) {
  if (!/^https?:\/\//i.test(String(url))) throw new Error("Invalid API URL.");
  const response = await axios.get(url, {
    timeout,
    responseType: "json",
    maxContentLength: MAX_DOWNLOAD_SIZE,
    maxBodyLength: MAX_DOWNLOAD_SIZE
  });
  return response.data;
}

async function fetchBuffer(url, timeout = 60000) {
  if (!/^https?:\/\//i.test(String(url))) throw new Error("Invalid download URL.");
  const response = await axios.get(url, {
    timeout,
    responseType: "arraybuffer",
    maxContentLength: MAX_DOWNLOAD_SIZE,
    maxBodyLength: MAX_DOWNLOAD_SIZE,
    maxRedirects: 5
  });
  const buffer = Buffer.from(response.data);
  if (!buffer.length) throw new Error("Downloaded file is empty.");
  if (buffer.length > MAX_DOWNLOAD_SIZE) throw new Error("File exceeds 64 MB limit.");
  return buffer;
}

module.exports = {
  getFfmpegBinary,
  runCmd,
  unwrapViewOnce,
  unwrapQuotedMessage,
  getQuotedOrOwn,
  findMediaNode,
  downloadMediaBuffer,
  downloadWaMedia,
  imageToWebpSticker,
  videoToWebpSticker,
  extractSoundClip,
  fetchJson,
  fetchBuffer
};
