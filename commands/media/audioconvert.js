const { execFile } = require("child_process");
const fs = require("fs");
const os = require("os");
const path = require("path");
const { promisify } = require("util");

const execFileAsync = promisify(execFile);

function getMediaTarget(msg) {
  const quoted = msg.message?.extendedTextMessage?.contextInfo?.quotedMessage;
  const src = quoted || msg.message || {};
  if (src.videoMessage) return { kind: "video", node: src.videoMessage };
  if (src.audioMessage) return { kind: "audio", node: src.audioMessage };
  return null;
}

module.exports = {
  name: "tomp3",
  aliases: ["videoaudio", "toaudio", "audiosticker", "as"],
  category: "media",
  async execute({ sock, msg, runtime, rawText = "" }) {
    const jid = msg.key.remoteJid;
    const prefix = runtime?.prefix || ".";
    const target = getMediaTarget(msg);

    if (!target) {
      await sock.sendMessage(
        jid,
        { text: `ویڈیو یا آڈیو پر ریپلائی کر کے ${prefix}tomp3 یا ${prefix}audiosticker لکھیں۔` },
        { quoted: msg }
      );
      return;
    }

    const lower = rawText.toLowerCase();
    const isVoiceRequest = lower.startsWith(`${prefix}audiosticker`) || lower.startsWith(`${prefix}as`);

    const id = `${Date.now()}_${Math.random().toString(36).slice(2)}`;
    const inputPath = path.join(os.tmpdir(), `src_${id}.${target.kind === "video" ? "mp4" : "ogg"}`);
    const outAudioPath = path.join(os.tmpdir(), `out_${id}.${isVoiceRequest ? "ogg" : "mp3"}`);

    try {
      const { downloadContentFromMessage } = require("@whiskeysockets/baileys");
      const stream = await downloadContentFromMessage(target.node, target.kind);
      const chunks = [];
      for await (const chunk of stream) chunks.push(chunk);
      fs.writeFileSync(inputPath, Buffer.concat(chunks));

      if (isVoiceRequest) {
        await execFileAsync("ffmpeg", [
          "-y",
          "-i",
          inputPath,
          "-vn",
          "-c:a",
          "libopus",
          "-b:a",
          "48k",
          outAudioPath,
        ]);
        await sock.sendMessage(
          jid,
          {
            audio: fs.readFileSync(outAudioPath),
            mimetype: "audio/ogg; codecs=opus",
            ptt: true,
          },
          { quoted: msg }
        );
      } else {
        await execFileAsync("ffmpeg", [
          "-y",
          "-i",
          inputPath,
          "-vn",
          "-acodec",
          "libmp3lame",
          "-ab",
          "128k",
          outAudioPath,
        ]);
        await sock.sendMessage(
          jid,
          {
            audio: fs.readFileSync(outAudioPath),
            mimetype: "audio/mpeg",
            ptt: false,
          },
          { quoted: msg }
        );
      }
    } catch (err) {
      await sock.sendMessage(jid, { text: `Audio conversion error: ${err.message}` }, { quoted: msg });
    } finally {
      for (const f of [inputPath, outAudioPath]) {
        if (fs.existsSync(f)) fs.unlinkSync(f);
      }
    }
  },
};
