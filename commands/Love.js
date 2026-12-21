const fs = require("fs");
const path = require("path");
const config = require("../config");
const { getPoolForCategory, pickRandomItem, sendVoiceSafe } = require("../lib/voiceHelper");

const TARGET_VOICE_FILE = "AUD-20261221-WA0035.opus";

const LOVE_POETRY = [
  "تم ملے ہو تو یہ احساس ہوا ہے مجھ کو\nمیری ہر سانس میں بس تیرا ہی چہرہ ہے کہیں",
  "تیری مسکان ہی تو میری صبح کی پہلی کرن ہے\nتجھ سے ہی جڑی میری ہر ایک دھڑکن ہے",
  "ہم نے مانگا بھی تو بس تجھ کو ہی مانگا رب سے\nتو ہی میری دعا، تو ہی میرا نصیب ٹھہرا",
  "کچھ خاص ہے تیرے ہونے سے میری دنیا میں\nورنہ یہ شامیں بھی کبھی اتنی حسین نہ تھیں"
];

let lastPoetry = "";
let lastVoice = "";

function extractTarget(msg, ctx = {}) {
  const contextInfo =
    msg?.message?.extendedTextMessage?.contextInfo ||
    msg?.message?.imageMessage?.contextInfo ||
    msg?.message?.videoMessage?.contextInfo ||
    msg?.message?.audioMessage?.contextInfo ||
    null;

  const participant =
    contextInfo?.participant ||
    (Array.isArray(contextInfo?.mentionedJid) && contextInfo.mentionedJid[0]) ||
    ctx?.sender ||
    msg?.key?.participant ||
    msg?.key?.remoteJid ||
    "";

  const cleanNumber = String(participant).split("@")[0].split(":")[0];
  return { jid: participant, number: cleanNumber };
}

function resolveTargetVoice() {
  const rootDir = config.rootDir || process.cwd();
  const candidates = [
    path.resolve(rootDir, "assets/audio", TARGET_VOICE_FILE),
    path.resolve(process.cwd(), "assets/audio", TARGET_VOICE_FILE)
  ];

  for (const filePath of candidates) {
    if (fs.existsSync(filePath)) return filePath;
  }

  if (process.env.LO_AUDIO_URL) {
    return String(process.env.LO_AUDIO_URL).trim();
  }

  if (process.env.AUDIO_BASE_URL) {
    return `${String(process.env.AUDIO_BASE_URL).replace(/\/+$/, "")}/${encodeURIComponent(TARGET_VOICE_FILE)}`;
  }

  return null;
}

module.exports = {
  name: "love",
  aliases: ["lo"],
  category: "fun",
  usage: ".love (reply to someone)",
  description: "Mention replied user with romantic poetry and send AUD-20261221-WA0035.opus voice note",

  async execute(sock, msg, ctx = {}) {
    const jid = ctx?.jid || msg?.key?.remoteJid;
    if (!jid || typeof sock?.sendMessage !== "function") return;

    const target = extractTarget(msg, ctx);
    const poetry = pickRandomItem(LOVE_POETRY, lastPoetry) || LOVE_POETRY[0];
    lastPoetry = poetry;

    const mentionLine = target.number ? `@${target.number}` : "جانِ من";
    const text = [
      `❤️ *${mentionLine}*`,
      "",
      poetry,
      "",
      "✨ *SHAHZAD MD*"
    ].join("\n");

    const payload = { text };
    if (target.jid) {
      payload.mentions = [target.jid];
    }

    await sock.sendMessage(jid, payload, { quoted: msg });

    const voiceSource =
      resolveTargetVoice() || pickRandomItem(getPoolForCategory("lo") || [], lastVoice);

    if (voiceSource) {
      lastVoice = voiceSource;
      await sendVoiceSafe(sock, jid, msg, voiceSource, { ptt: true });
    }
  }
};
