const fs = require("fs");
const path = require("path");
const crypto = require("crypto");
const axios = require("axios");
const { execFile } = require("child_process");
const config = require("../config");

const MAX_BYTES = () => config.maxMediaMb * 1024 * 1024;

let ffmpegBin = "ffmpeg";
try {
  const staticPath = require("ffmpeg-static");
  if (typeof staticPath === "string" && staticPath.trim() && fs.existsSync(staticPath.trim())) {
    ffmpegBin = staticPath.trim();
  }
} catch (_) {
  ffmpegBin = "ffmpeg";
}

function tempPath(ext, sub = "downloads") {
  const dir = path.resolve(config.tempDir, sub);
  fs.mkdirSync(dir, { recursive: true });
  return path.join(dir, `${Date.now()}_${crypto.randomBytes(6).toString("hex")}.${ext}`);
}

function cleanup(...files) {
  for (const f of files.flat()) {
    if (!f) continue;
    try {
      fs.rmSync(f, { force: true });
    } catch {}
  }
}

// Remove leftovers in TEMP_DIR older than maxAgeMs.
function purgeTemp(maxAgeMs = 60 * 60 * 1000) {
  const walk = (dir) => {
    if (!fs.existsSync(dir)) return;
    for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
      const p = path.join(dir, e.name);
      try {
        if (e.isDirectory()) walk(p);
        else if (Date.now() - fs.statSync(p).mtimeMs > maxAgeMs) fs.rmSync(p, { force: true });
      } catch {}
    }
  };
  walk(path.resolve(config.tempDir));
}

async function downloadWaMedia(node, kind) {
  const { downloadContentFromMessage } = require("@whiskeysockets/baileys");
  const stream = await downloadContentFromMessage(node, kind);
  const chunks = [];
  let size = 0;
  for await (const c of stream) {
    size += c.length;
    if (size > MAX_BYTES()) throw new Error(`File is larger than ${config.maxMediaMb} MB.`);
    chunks.push(c);
  }
  return Buffer.concat(chunks);
}

function getQuotedOrOwn(msg) {
  const quoted = msg?.message?.extendedTextMessage?.contextInfo?.quotedMessage;
  return quoted || msg?.message || {};
}

function ffmpeg(args, timeoutMs = 120000) {
  return new Promise((resolve, reject) => {
    execFile(ffmpegBin, ["-y", "-hide_banner", "-loglevel", "error", ...args], { timeout: timeoutMs }, (err, _o, stderr) => {
      if (!err) return resolve();
      if (err.code === "ENOENT") return reject(new Error("ffmpeg is not installed on this server."));
      if (err.killed) return reject(new Error("Conversion timed out."));
      reject(new Error((stderr || err.message).toString().trim().split("\n").pop()));
    });
  });
}

async function downloadUrlToFile(url, file, timeoutMs = 120000) {
  const res = await axios.get(url, {
    responseType: "stream",
    timeout: timeoutMs,
    maxContentLength: MAX_BYTES(),
    maxRedirects: 5,
  });
  const len = Number(res.headers["content-length"] || 0);
  if (len > MAX_BYTES()) {
    res.data.destroy();
    throw new Error(`File is larger than ${config.maxMediaMb} MB.`);
  }
  await new Promise((resolve, reject) => {
    let size = 0;
    const out = fs.createWriteStream(file);
    const timer = setTimeout(() => {
      res.data.destroy(new Error("Download timed out."));
    }, timeoutMs);
    res.data.on("data", (c) => {
      size += c.length;
      if (size > MAX_BYTES()) res.data.destroy(new Error(`File is larger than ${config.maxMediaMb} MB.`));
    });
    res.data.on("error", (e) => {
      clearTimeout(timer);
      out.destroy();
      reject(e);
    });
    out.on("error", reject);
    out.on("finish", () => {
      clearTimeout(timer);
      resolve();
    });
    res.data.pipe(out);
  });
  return res.headers["content-type"] || "";
}

module.exports = { tempPath, cleanup, purgeTemp, downloadWaMedia, getQuotedOrOwn, ffmpeg, downloadUrlToFile };
