const SOCIAL = (() => {
  try {
    return require("../lib/social");
  } catch {
    return {};
  }
})();

const LANG_MAP = {
  ur: "ur",
  urdu: "ur",
  en: "en",
  english: "en",
  hi: "hi",
  hindi: "hi",
  ar: "ar",
  arabic: "ar",
  tr: "tr",
  ru: "ru",
  es: "es",
  fr: "fr",
  de: "de"
};

function splitTextChunks(text, maxLen = 180) {
  const clean = String(text || "").trim();
  if (!clean) return [];
  if (clean.length <= maxLen) return [clean];

  const words = clean.split(/\s+/);
  const chunks = [];
  let current = "";

  for (const w of words) {
    if (w.length > maxLen) {
      if (current) {
        chunks.push(current);
        current = "";
      }
      for (let i = 0; i < w.length; i += maxLen) {
        chunks.push(w.slice(i, i + maxLen));
      }
      continue;
    }
    const next = current ? `${current} ${w}` : w;
    if (next.length > maxLen) {
      chunks.push(current);
      current = w;
    } else {
      current = next;
    }
  }
  if (current) chunks.push(current);
  return chunks;
}

function parseLangAndText(raw) {
  const parts = String(raw || "").trim().split(/\s+/);
  if (parts.length > 1) {
    const first = parts[0].toLowerCase();
    if (LANG_MAP[first]) {
      return {
        lang: LANG_MAP[first],
        text: parts.slice(1).join(" ").trim()
      };
    }
  }
  return { lang: "ur", text: String(raw || "").trim() };
}

async function fetchTtsBuffer(chunk, lang) {
  const candidates = [];

  if (typeof SOCIAL.getTtsUrl === "function") {
    try {
      const customUrl = SOCIAL.getTtsUrl(chunk, lang);
      if (customUrl) candidates.push(customUrl);
    } catch {}
  }

  candidates.push(
    `https://translate.google.com/translate_tts?ie=UTF-8&client=tw-ob&tl=${encodeURIComponent(lang)}&q=${encodeURIComponent(chunk)}`
  );
  candidates.push(
    `https://translate.googleapis.com/translate_tts?client=gtx&ie=UTF-8&tl=${encodeURIComponent(lang)}&dt=t&q=${encodeURIComponent(chunk)}`
  );

  let lastErr = null;
  for (const url of candidates) {
    try {
      const res = await fetch(url, {
        headers: {
          "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36",
          Referer: "https://translate.google.com/"
        },
        signal: AbortSignal.timeout(20000)
      });
      if (!res.ok) {
        lastErr = new Error(`HTTP ${res.status}`);
        continue;
      }
      const contentType = res.headers.get("content-type") || "";
      const buf = Buffer.from(await res.arrayBuffer());
      if (!buf.length || contentType.includes("text/html")) {
        lastErr = new Error("TTS response audio nahi tha");
        continue;
      }
      return buf;
    } catch (err) {
      lastErr = err;
    }
  }

  throw lastErr || new Error("TTS fetch fail ho gaya");
}

module.exports = {
  name: "tts",
  aliases: ["gtts", "read"],
  category: "social",
  description: "Convert Urdu, English, or other text into a WhatsApp voice note",

  async execute(sock, msg, ctx) {
    const jid = ctx?.jid || msg?.key?.remoteJid;
    if (!jid) return;

    const raw = String(ctx?.argsText || (ctx?.args || []).join(" ") || "").trim();
    if (!raw) {
      await sock.sendMessage(
        jid,
        {
          text: [
            "استعمال: `.tts <ٹیکسٹ>` (ڈیفالٹ اردو)",
            "زبان کے ساتھ: `.tts en Hello world` یا `.tts hi नमस्ते`",
            "مثال: `.tts السلام علیکم، کیسے ہیں آپ؟`"
          ].join("\n")
        },
        { quoted: msg }
      );
      return;
    }

    const { lang, text } = parseLangAndText(raw);
    const chunks = splitTextChunks(text, 180).slice(0, 5);

    try {
      for (const chunk of chunks) {
        const audioBuf = await fetchTtsBuffer(chunk, lang);
        await sock.sendMessage(
          jid,
          {
            audio: audioBuf,
            mimetype: "audio/mpeg",
            ptt: true
          },
          { quoted: msg }
        );
      }
    } catch (err) {
      await sock.sendMessage(
        jid,
        { text: `⚠️ TTS وائس نہیں بن سکی: ${err.message}` },
        { quoted: msg }
      );
    }
  }
};
