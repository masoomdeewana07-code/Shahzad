
const fs = require("fs");
const path = require("path");
const os = require("os");
const { execFile } = require("child_process");
const {
  downloadContentFromMessage
} = require("@whiskeysockets/baileys");

function runCmd(cmd, args, timeoutMs = 60000) {
  return new Promise((resolve, reject) => {
    execFile(
      cmd,
      args,
      {
        timeout: timeoutMs,
        maxBuffer: 20 * 1024 * 1024
      },
      (err, stdout, stderr) => {
        if (err) {
          return reject(
            new Error(stderr || err.message || `${cmd} failed`)
          );
        }

        resolve({ stdout, stderr });
      }
    );
  });
}

function unwrapQuotedMessage(msg) {
  const ctx =
    msg?.message?.extendedTextMessage?.contextInfo ||
    msg?.message?.imageMessage?.contextInfo ||
    msg?.message?.videoMessage?.contextInfo ||
    msg?.message?.audioMessage?.contextInfo ||
    msg?.message?.stickerMessage?.contextInfo ||
    null;

  return ctx?.quotedMessage || null;
}

function getQuotedOrOwn(msg) {
  const quoted = unwrapQuotedMessage(msg);

  if (quoted) return quoted;

  const content = msg?.message || {};

  if (content.ephemeralMessage?.message) {
    return content.ephemeralMessage.message;
  }

  return content;
}

function findMediaNode(msg) {
  const quoted = unwrapQuotedMessage(msg);
  const own = msg?.message || {};

  const candidates = [own, quoted].filter(Boolean);

  for (const m of candidates) {
    if (m.imageMessage) {
      return { type: "image", node: m.imageMessage };
    }

    if (m.videoMessage) {
      return { type: "video", node: m.videoMessage };
    }

    if (m.audioMessage) {
      return { type: "audio", node: m.audioMessage };
    }

    if (m.stickerMessage) {
      return { type: "sticker", node: m.stickerMessage };
    }

    if (
      m.documentMessage &&
      /^(image|video|audio)\//i.test(
        m.documentMessage.mimetype || ""
      )
    ) {
      return {
        type: m.documentMessage.mimetype.split("/")[0],
        node: m.documentMessage
      };
    }
  }

  return null;
}

async function downloadMediaBuffer(mediaInfo) {
  if (!mediaInfo?.node || !mediaInfo?.type) return null;

  const stream = await downloadContentFromMessage(
    mediaInfo.node,
    mediaInfo.type
  );

  const chunks = [];

  for await (const chunk of stream) {
    chunks.push(chunk);
  }

  return Buffer.concat(chunks);
}

async function downloadWaMedia(node, type) {
  return downloadMediaBuffer({ node, type });
}

async function videoToWebpSticker(inputBuffer, maxSeconds = 10) {
  const tmpDir = fs.mkdtempSync(
    path.join(os.tmpdir(), "wa-stk-")
  );

  const inFile = path.join(tmpDir, "input.mp4");
  const outFile = path.join(tmpDir, "out.webp");

  try {
    fs.writeFileSync(inFile, inputBuffer);

    await runCmd("ffmpeg", [
      "-y",
      "-i", inFile,
      "-t", String(Math.min(Math.max(maxSeconds, 1), 30)),
      "-vf",
      "scale=512:512:force_original_aspect_ratio=decrease,fps=12,pad=512:512:(ow-iw)/2:(oh-ih)/2:color=0x00000000",
      "-vcodec", "libwebp",
      "-loop", "0",
      "-preset", "default",
      "-an",
      "-vsync", "0",
      outFile
    ]);

    return fs.readFileSync(outFile);
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
}

async function imageToWebpSticker(inputBuffer) {
  const tmpDir = fs.mkdtempSync(
    path.join(os.tmpdir(), "wa-img-")
  );

  const inFile = path.join(tmpDir, "input.jpg");
  const outFile = path.join(tmpDir, "out.webp");

  try {
    fs.writeFileSync(inFile, inputBuffer);

    await runCmd("ffmpeg", [
      "-y",
      "-i", inFile,
      "-vf",
      "scale=512:512:force_original_aspect_ratio=decrease,pad=512:512:(ow-iw)/2:(oh-ih)/2:color=0x00000000",
      "-vcodec", "libwebp",
      "-loop", "0",
      "-preset", "picture",
      outFile
    ]);

    return fs.readFileSync(outFile);
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
}

async function extractSoundClip(inputBuffer, isVideo = true, seconds = 30) {
  const tmpDir = fs.mkdtempSync(
    path.join(os.tmpdir(), "wa-snd-")
  );

  const inFile = path.join(
    tmpDir,
    isVideo ? "in.mp4" : "in.bin"
  );

  const outFile = path.join(tmpDir, "sound.ogg");

  try {
    fs.writeFileSync(inFile, inputBuffer);

    await runCmd("ffmpeg", [
      "-y",
      "-i", inFile,
      "-t", String(Math.min(Math.max(seconds, 1), 30)),
      "-vn",
      "-c:a", "libopus",
      "-ac", "1",
      "-ar", "48000",
      "-avoid_negative_ts", "make_zero",
      outFile
    ]);

    return fs.readFileSync(outFile);
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
}

async function fetchJson(url) {
  const res = await fetch(url, {
    signal: AbortSignal.timeout(25000)
  });

  if (!res.ok) throw new Error(`HTTP ${res.status}`);

  return res.json();
}

async function fetchBuffer(url) {
  const res = await fetch(url, {
    signal: AbortSignal.timeout(60000)
  });

  if (!res.ok) throw new Error(`HTTP ${res.status}`);

  return Buffer.from(await res.arrayBuffer());
}

module.exports = {
  getQuotedOrOwn,
  findMediaNode,
  downloadMediaBuffer,
  downloadWaMedia,
  videoToWebpSticker,
  imageToWebpSticker,
  extractSoundClip,
  fetchJson,
  fetchBuffer
};
