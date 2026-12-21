const fs = require("fs");
const os = require("os");
const path = require("path");
const { execFile } = require("child_process");
const { downloadContentFromMessage } = require("@whiskeysockets/baileys");

function getFfmpegBinary() {
  try {
    const ffmpegStatic = require("ffmpeg-static");
    if (ffmpegStatic && fs.existsSync(ffmpegStatic)) return ffmpegStatic;
  } catch {}
  return "ffmpeg";
}

function runCmd(cmd, args, timeoutMs = 90000) {
  return new Promise((resolve, reject) => {
    execFile(cmd, args, { timeout: timeoutMs, maxBuffer: 25 * 1024 * 1024 }, (err, stdout, stderr) => {
      if (err) return reject(new Error(stderr || err.message || `${cmd} failed`));
      resolve({ stdout, stderr });
    });
  });
}

function unwrapViewOnce(content) {
  if (!content || typeof content !== "object") return null;
  return (
    content?.viewOnceMessage?.message ||
    content?.viewOnceMessageV2?.message ||
    content?.viewOnceMessageV2Extension?.message ||
    content?.ephemeralMessage?.message ||
    content
  );
}

function unwrapQuotedMessage(msg) {
  const m = unwrapViewOnce(msg?.message);
  const ctx =
    m?.extendedTextMessage?.contextInfo ||
    m?.imageMessage?.contextInfo ||
    m?.videoMessage?.contextInfo ||
    m?.audioMessage?.contextInfo ||
    m?.documentMessage?.contextInfo ||
    m?.stickerMessage?.contextInfo ||
    null;

  return unwrapViewOnce(ctx?.quotedMessage || null);
}

function findMediaNode(msg) {
  const direct = unwrapViewOnce(msg?.message);
  const quoted = unwrapQuotedMessage(msg);
  const candidates = [quoted, direct].filter(Boolean);

  for (const m of candidates) {
    if (m.videoMessage) return { type: "video", node: m.videoMessage };
    if (m.imageMessage) return { type: "image", node: m.imageMessage };
    if (m.stickerMessage) return { type: "sticker", node: m.stickerMessage };
    if (m.audioMessage) return { type: "audio", node: m.audioMessage };
    if (m.documentMessage && /^(image|video|audio)\//i.test(m.documentMessage.mimetype || "")) {
      const kind = m.documentMessage.mimetype.split("/")[0];
      return { type: kind, node: m.documentMessage };
    }
  }
  return null;
}

async function downloadMediaBuffer(mediaInfo) {
  if (!mediaInfo?.node || !mediaInfo?.type) return null;
  const stream = await downloadContentFromMessage(mediaInfo.node, mediaInfo.type);
  const chunks = [];
  for await (const chunk of stream) {
    chunks.push(chunk);
  }
  return Buffer.concat(chunks);
}

async function imageToWebpSticker(inputBuffer) {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "wa-img-"));
  const inFile = path.join(tmpDir, "input.jpg");
  const outFile = path.join(tmpDir, "out.webp");
  fs.writeFileSync(inFile, inputBuffer);

  try {
    await runCmd(getFfmpegBinary(), [
      "-y",
      "-i",
      inFile,
      "-vf",
      "scale=512:512:force_original_aspect_ratio=decrease,pad=512:512:(ow-iw)/2:(oh-ih)/2:color=0x00000000",
      "-vcodec",
      "libwebp",
      "-loop",
      "0",
      "-preset",
      "picture",
      "-an",
      "-vsync",
      "0",
      outFile
    ]);
    return fs.readFileSync(outFile);
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
}

async function videoToWebpSticker(inputBuffer, maxSeconds = 8) {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "wa-vid-"));
  const inFile = path.join(tmpDir, "input.mp4");
  const outFile = path.join(tmpDir, "out.webp");
  fs.writeFileSync(inFile, inputBuffer);

  const duration = String(Math.min(Math.max(maxSeconds, 1), 10));
  const vf =
    "scale=512:512:force_original_aspect_ratio=decrease,fps=12,pad=512:512:(ow-iw)/2:(oh-ih)/2:color=0x00000000";

  try {
    await runCmd(getFfmpegBinary(), [
      "-y",
      "-i",
      inFile,
      "-t",
      duration,
      "-vf",
      vf,
      "-vcodec",
      "libwebp",
      "-filter_complex",
      "[0:v] fps=12,scale=512:512:force_original_aspect_ratio=decrease,pad=512:512:(ow-iw)/2:(oh-ih)/2:color=0x00000000,setsar=1,split [a][b]; [a] palettegen=reserve_transparent=on:transparency_color=ffffff [p]; [b][p] paletteuse",
      "-loop",
      "0",
      "-preset",
      "default",
      "-an",
      "-vsync",
      "0",
      outFile
    ]);
    return fs.readFileSync(outFile);
  } catch {
    await runCmd(getFfmpegBinary(), [
      "-y",
      "-i",
      inFile,
      "-t",
      duration,
      "-vf",
      vf,
      "-c:v",
      "libwebp",
      "-q:v",
      "55",
      "-loop",
      "0",
      "-an",
      "-vsync",
      "0",
      outFile
    ]);
    return fs.readFileSync(outFile);
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
}

async function extractSoundClip(inputBuffer, isVideo = true, seconds = 30) {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "wa-snd-"));
  const inFile = path.join(tmpDir, isVideo ? "in.mp4" : "in.bin");
  const outFile = path.join(tmpDir, "sound.ogg");
  fs.writeFileSync(inFile, inputBuffer);

  try {
    await runCmd(getFfmpegBinary(), [
      "-y",
      "-i",
      inFile,
      "-t",
      String(Math.min(Math.max(seconds, 1), 30)),
      "-vn",
      "-c:a",
      "libopus",
      "-ac",
      "1",
      "-ar",
      "48000",
      "-avoid_negative_ts",
      "make_zero",
      outFile
    ]);
    return fs.readFileSync(outFile);
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
}

async function fetchJson(url) {
  const res = await fetch(url, { signal: AbortSignal.timeout(25000) });
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  return res.json();
}

async function fetchBuffer(url) {
  const res = await fetch(url, { signal: AbortSignal.timeout(90000) });
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  const arr = await res.arrayBuffer();
  return Buffer.from(arr);
}

module.exports = {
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
