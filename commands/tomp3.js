
const fs = require("fs");
const os = require("os");
const path = require("path");
const ffmpeg = require("fluent-ffmpeg");

let ffmpegPath = null;

try {
  ffmpegPath = require("ffmpeg-static");
} catch {}

if (ffmpegPath) {
  ffmpeg.setFfmpegPath(ffmpegPath);
}

const mediaHelper = (() => {
  try {
    return require("../lib/mediaHelper");
  } catch {
    return null;
  }
})();

function runFfmpeg(inputPath, outputPath, options = []) {
  return new Promise((resolve, reject) => {
    ffmpeg(inputPath)
      .noVideo()
      .audioCodec("libmp3lame")
      .audioBitrate(128)
      .outputOptions(options)
      .on("end", () => resolve(outputPath))
      .on("error", reject)
      .save(outputPath);
  });
}

async function resolveMediaBuffer(msg, ctx) {
  if (Buffer.isBuffer(ctx?.media?.buffer)) {
    return ctx.media.buffer;
  }

  if (Buffer.isBuffer(ctx?.quotedMedia?.buffer)) {
    return ctx.quotedMedia.buffer;
  }

  if (typeof ctx?.downloadMedia === "function") {
    try {
      const buffer = await ctx.downloadMedia();
      if (Buffer.isBuffer(buffer)) return buffer;
    } catch {}
  }

  if (
    typeof mediaHelper?.findMediaNode === "function" &&
    typeof mediaHelper?.downloadMediaBuffer === "function"
  ) {
    try {
      const node = mediaHelper.findMediaNode(msg);
      if (node) {
        const buffer = await mediaHelper.downloadMediaBuffer(node);
        if (Buffer.isBuffer(buffer)) return buffer;
      }
    } catch {}
  }

  return null;
}

module.exports = {
  name: "tomp3",
  aliases: ["mp3", "toaudio", "audiosticker", "videoaudio"],
  category: "media",
  usage: ".tomp3 (reply to audio/video)",
  description: "Convert replied audio or video to MP3",

  async execute(sock, msg, ctx = {}) {
    const jid = ctx.jid || msg?.key?.remoteJid;
    if (!jid) return;

    const invoked = String(ctx.commandName || "tomp3").toLowerCase();

    let tmpDir;

    try {
      const buffer = await resolveMediaBuffer(msg, ctx);

      if (!buffer || !buffer.length) {
        await sock.sendMessage(
          jid,
          { text: "Reply to an audio or video message first." },
          { quoted: msg }
        );
        return;
      }

      if (!ffmpegPath) {
        await sock.sendMessage(
          jid,
          { text: "FFmpeg is not installed or available on this server." },
          { quoted: msg }
        );
        return;
      }

      tmpDir = fs.mkdtempSync(
        path.join(os.tmpdir(), "shahzad-audio-")
      );

      const inputFile = path.join(tmpDir, "input.bin");
      const outputFile = path.join(tmpDir, "output.mp3");

      fs.writeFileSync(inputFile, buffer);

      await runFfmpeg(inputFile, outputFile);

      if (!fs.existsSync(outputFile)) {
        throw new Error("Converted audio file was not created.");
      }

      const outputBuffer = fs.readFileSync(outputFile);

      if (!outputBuffer.length) {
        throw new Error("Converted audio file is empty.");
      }

      if (invoked === "audiosticker") {
        await sock.sendMessage(
          jid,
          {
            audio: outputBuffer,
            mimetype: "audio/mpeg",
            ptt: false
          },
          { quoted: msg }
        );
        return;
      }

      await sock.sendMessage(
        jid,
        {
          document: outputBuffer,
          mimetype: "audio/mpeg",
          fileName:
            invoked === "videoaudio"
              ? "video-audio.mp3"
              : "converted-audio.mp3"
        },
        { quoted: msg }
      );
    } catch (error) {
      console.error("[TOMP3 ERROR]", error);

      try {
        await sock.sendMessage(
          jid,
          {
            text: `Audio conversion failed: ${
              error?.message || "Unknown error"
            }`
          },
          { quoted: msg }
        );
      } catch (sendError) {
        console.error("[TOMP3 SEND ERROR]", sendError);
      }
    } finally {
      if (tmpDir) {
        try {
          fs.rmSync(tmpDir, {
            recursive: true,
            force: true
          });
        } catch (cleanupError) {
          console.error("[TOMP3 CLEANUP ERROR]", cleanupError);
        }
      }
    }
  }
};
