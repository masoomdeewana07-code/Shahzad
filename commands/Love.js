const { getPoolForCategory, pickRandomItem, sendVoiceSafe } = require("../lib/voiceHelper");

// Yahan apni asal file ka naam (maslan "AUD-xxxx.opus") ya direct URL rakhein
const KYC_VOICE_FILE = process.env.LO_AUDIO_URL || process.env.KYC_AUDIO_FILE || "";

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

module.exports = {
  name: "love",
  aliases: ["lo"],
  category: "fun",
  usage: ".love (reply to someone)",
  description: "Mention replied user with romantic poetry and send voice note",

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

    const voiceSource = KYC_VOICE_FILE || pickRandomItem(getPoolForCategory("lo") || [], lastVoice);
    if (voiceSource) {
      lastVoice = voiceSource;
      await sendVoiceSafe(sock, jid, msg, voiceSource, { ptt: true });
    }
  }
};
