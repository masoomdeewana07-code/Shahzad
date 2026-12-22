
const axios = require("axios");
const { spawn } = require("child_process");
const ffmpegPath = require("ffmpeg-static");

const LANGUAGES = {
  ur: "ur", urdu: "ur",
  en: "en", english: "en",
  hi: "hi", hindi: "hi",
  pa: "pa", punjabi: "pa",
  ar: "ar", arabic: "ar",
  tr: "tr", turkish: "tr",
  ru: "ru", russian: "ru",
  es: "es", spanish: "es",
  fr: "fr", french: "fr",
  de: "de", german: "de"
};

function parseInput(raw) {
  const input = String(raw || "").trim();
  const match = input.match(/^(\S+)\s+([\s\S]+)$/);

  if (match && LANGUAGES[match[1].toLowerCase()]) {
    return {
      lang: LANGUAGES[match[1].toLowerCase()],
      text: match[2].trim()
    };
  }

  return { lang: "ur", text: input };
}

function splitText(text, limit = 180) {
  const words = text.split(/\s+/);
  const chunks = [];
  let current = "";

  for (const word of words) {
    const next = current ? `${current} ${word}` : word;

    if (next.length > limit && current) {
      chunks.push(current);
      current = word;
    } else {
      current = next;
    }
  }

  if (current) chunks.push(current);
  return chunks.slice(0, 5);
}

async function getAudio(text, lang) {
  const url =
    "https://translate.googleapis.com/translate_tts" +
    `?client=gtx&ie=UTF-8&tl=${encodeURIComponent(lang)}` +
    `&dt=t&q=${encodeURIComponent(text)}`;

  const response = await axios.get(url, {
    responseType: "arraybuffer",
    timeout: 30000,
    headers: { "User-Agent": "Mozilla/5.0" }
  });

  const buffer = Buffer.from(response.data);

  if (!buffer.length) {
    throw new Error("TTS audio خالی موصول ہوئی۔");
  }

  return buffer;
}

function toOpus(input) {
  return new Promise((resolve, reject) => {
    if (!ffmpegPath) {
      return reject(new Error("FFmpeg دستیاب نہیں۔"));
    }

    const proc = spawn(ffmpegPath, [
      "-hide_banner",
      "-loglevel", "error",
      "-i", "pipe:0",
      "-vn",
      "-ac", "1",
      "-ar", "48000",
      "-c:a", "libopus",
      "-b:a", "32k",
      "-application", "voip",
      "-f", "ogg",
      "pipe:1"
    ]);

    const output = [];
    const errors = [];

    proc.stdout.on("data", chunk => output.push(chunk));
    proc.stderr.on("data", chunk => errors.push(chunk));
    proc.on("error", reject);

    proc.on("close", code => {
      const result = Buffer.concat(output);

      if (code !== 0 || !result.length) {
        return reject(new Error(
          Buffer.concat(errors).toString() || "Audio conversion failed"
        ));
      }

      resolve(result);
    });

    proc.stdin.on("error", () => {});
    proc.stdin.end(input);
  });
}

module.exports = {
  name: "tts",
  aliases: ["gtts", "read"],
  category: "social",
  description: "Convert text into WhatsApp voice note",

  async execute(sock, msg, ctx = {}) {
    const jid = ctx.jid || msg?.key?.remoteJid;
    if (!jid) return;

    const raw = String(
      ctx.argsText || (ctx.args || []).join(" ") || ""
    ).trim();

    if (!raw) {
      return sock.sendMessage(jid, {
        text:
          "🗣️ *TTS استعمال*\n\n" +
          "`.tts السلام علیکم`\n" +
          "`.tts en Hello how are you?`\n" +
          "`.tts hi नमस्ते`\n" +
          "`.tts pa ਸਤ ਸ੍ਰੀ ਅਕਾਲ`\n\n" +
          "ڈیفالٹ زبان اردو ہے۔"
      }, { quoted: msg });
    }

    const { lang, text } = parseInput(raw);

    if (!text) return;

    try {
      const chunks = splitText(text);

      for (const chunk of chunks) {
        const mp3 = await getAudio(chunk, lang);
        const opus = await toOpus(mp3);

        await sock.sendMessage(jid, {
          audio: opus,
          mimetype: "audio/ogg; codecs=opus",
          ptt: true
        }, { quoted: msg });
      }
    } catch (error) {
      console.error("[TTS ERROR]", error);

      await sock.sendMessage(jid, {
        text: `❌ TTS Error: ${error.message}`
      }, { quoted: msg });
    }
  }
};
