const fs = require("fs");
const os = require("os");
const path = require("path");
const ffmpeg = require("fluent-ffmpeg");
const ffmpegPath = require("ffmpeg-static");

if (ffmpegPath) {
  ffmpeg.setFfmpegPath(ffmpegPath);
}

function runFfmpeg(inputPath, outputPath, args = []) {
  return new Promise((resolve, reject) => {
    const cmd = ffmpeg(inputPath);
    if (args.length) cmd.outputOptions(args);
    cmd
      .save(outputPath)
      .on("end", () => resolve(outputPath))
      .on("error", (err) => reject(err));
  });
}

module.exports = {
  name: "tomp3",
  aliases: ["mp3", "toaudio", "audiosticker", "as", "videoaudio"],
  category: "media",
  usage: ".tomp3 (reply to audio/video)",
  description: "Convert replied audio or video to MP3 or audio sticker",

  async execute(sock, msg, ctx = {}) {
    const jid = ctx.jid || msg?.key?.remoteJid;
    const media = ctx.media || ctx.quotedMedia;
    if (!media?.buffer) {
      await sock.sendMessage(jid, { text: "Reply to an audio or video message first." }, { quoted: msg });
      return;
    }

    const invoked = String(ctx.commandName || "tomp3").toLowerCase();
    const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "shahzad-audio-"));
    const inputFile = path.join(tmpDir, `input_${Date.now()}.bin`);
    const outputFile = path.join(tmpDir, `output_${Date.now()}.mp3`);

    try {
      fs.writeFileSync(inputFile, media.buffer);

      if (invoked === "audiosticker" || invoked === "as") {
        await runFfmpeg(inputFile, outputFile, ["-vn", "-acodec", "libmp3lame", "-ab", "128k"]);
        const audioBuf = fs.readFileSync(outputFile);
        await sock.sendMessage(jid, { audio: audioBuf, mimetype: "audio/mpeg", ptt: false }, { quoted: msg });
        return;
      }

      await runFfmpeg(inputFile, outputFile, ["-vn", "-acodec", "libmp3lame", "-q:a", "2"]);
      const mp3Buf = fs.readFileSync(outputFile);
      await sock.sendMessage(
        jid,
        {
          document: mp3Buf,
          mimetype: "audio/mpeg",
          fileName: `${invoked === "videoaudio" ? "video-audio" : "converted"}.mp3`
        },
        { quoted: msg }
      );
    } catch (err) {
      await sock.sendMessage(jid, { text: `Audio conversion failed: ${err?.message || err}` }, { quoted: msg });
    } finally {
      fs.rmSync(tmpDir, { recursive: true, force: true });
    }
  }
};
