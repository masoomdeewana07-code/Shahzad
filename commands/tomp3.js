const fs = require("fs");
const os = require("os");
const path = require("path");
const crypto = require("crypto");
const ffmpeg = require("fluent-ffmpeg");

let ffmpegStaticPath = "";
try {
  ffmpegStaticPath = require("ffmpeg-static");
} catch (_) {
  ffmpegStaticPath = "";
}

if (ffmpegStaticPath && fs.existsSync(ffmpegStaticPath)) {
  ffmpeg.setFfmpegPath(ffmpegStaticPath);
}

module.exports = {
  name: "tomp3",
  aliases: ["mp3", "toaudio"],
  category: "media",
  description: "Convert replied video or audio to MP3",

  async execute(sock, msg, ctx) {
    const { jid, media, downloadMedia } = ctx;

    if (!media || !["video", "audio"].includes(media.type)) {
      await sock.sendMessage(
        jid,
        { text: "کسی *video* یا *audio* کو ریپلائی کر کے `.tomp3` لکھیں۔" },
        { quoted: msg }
      );
      return;
    }

    const buffer = await downloadMedia();
    const id = `${Date.now()}_${crypto.randomBytes(4).toString("hex")}`;
    const inPath = path.join(os.tmpdir(), `in_${id}.bin`);
    const outPath = path.join(os.tmpdir(), `out_${id}.mp3`);

    fs.writeFileSync(inPath, buffer);

    try {
      await new Promise((resolve, reject) => {
        ffmpeg(inPath)
          .noVideo()
          .audioCodec("libmp3lame")
          .audioBitrate("128k")
          .output(outPath)
          .on("end", resolve)
          .on("error", reject)
          .run();
      });

      const mp3Buffer = fs.readFileSync(outPath);
      await sock.sendMessage(
        jid,
        {
          audio: mp3Buffer,
          mimetype: "audio/mpeg",
          ptt: false
        },
        { quoted: msg }
      );
    } finally {
      try { if (fs.existsSync(inPath)) fs.unlinkSync(inPath); } catch (_) {}
      try { if (fs.existsSync(outPath)) fs.unlinkSync(outPath); } catch (_) {}
    }
  }
};
