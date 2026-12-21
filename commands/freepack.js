
const crypto = require("crypto");

const FACTS = [
  "Honey never spoils when sealed properly.",
  "Octopuses have three hearts and blue blood.",
  "A day on Venus is longer than its year."
];

const JOKES = [
  "Why did the developer go broke? Because he used up all his cache.",
  "My code works and I have no idea why."
];

const EIGHT_BALL = [
  "Yes, definitely.",
  "Ask again later.",
  "Not looking good right now.",
  "100% sure."
];

function extractText(msg) {
  const m = msg?.message || {};
  return (
    m.conversation ||
    m.extendedTextMessage?.text ||
    m.imageMessage?.caption ||
    m.videoMessage?.caption ||
    ""
  ).trim();
}

module.exports = {
  name: "freepack",
  aliases: [
    "quote", "fact", "joke", "8ball", "rate",
    "reverse", "upper", "lower", "count", "encode", "decode", "uuid", "password"
  ],
  category: "tools",
  description: "Built-in zero-dependency fun and text utilities",

  async execute(sock, msg, ctx = {}) {
    const jid = ctx?.jid || msg?.key?.remoteJid;
    if (!jid) return;

    const prefix = ctx?.prefix || ".";
    const raw = extractText(msg);
    const firstToken = raw.split(/\s+/)[0]?.toLowerCase() || "";
    const cmd = firstToken.startsWith(prefix) ? firstToken.slice(prefix.length) : "freepack";
    const arg = raw.slice(firstToken.length).trim();

    let reply = "";
    switch (cmd) {
      case "fact":
        reply = `💡 *Fact:* ${FACTS[Math.floor(Math.random() * FACTS.length)]}`;
        break;
      case "joke":
        reply = `😂 *Joke:* ${JOKES[Math.floor(Math.random() * JOKES.length)]}`;
        break;
      case "quote":
        reply = `✨ *Quote:* "${arg || "Keep shipping small improvements every day."}"`;
        break;
      case "8ball":
        reply = `🎱 *8Ball:* ${EIGHT_BALL[Math.floor(Math.random() * EIGHT_BALL.length)]}`;
        break;
      case "rate":
        reply = `⭐ *Rate:* ${arg || "This"} is *${Math.floor(Math.random() * 11)}/10*`;
        break;
      case "reverse":
        reply = arg ? arg.split("").reverse().join("") : `Usage: ${prefix}reverse <text>`;
        break;
      case "upper":
        reply = arg ? arg.toUpperCase() : `Usage: ${prefix}upper <text>`;
        break;
      case "lower":
        reply = arg ? arg.toLowerCase() : `Usage: ${prefix}lower <text>`;
        break;
      case "count":
        reply = arg
          ? `Chars: ${arg.length} | Words: ${arg.split(/\s+/).filter(Boolean).length}`
          : `Usage: ${prefix}count <text>`;
        break;
      case "encode":
        reply = arg ? Buffer.from(arg, "utf8").toString("base64") : `Usage: ${prefix}encode <text>`;
        break;
      case "decode":
        reply = arg ? Buffer.from(arg, "base64").toString("utf8") : `Usage: ${prefix}decode <base64>`;
        break;
      case "uuid":
        reply = crypto.randomUUID();
        break;
      case "password": {
        const len = Math.min(32, Math.max(8, Number(arg) || 14));
        reply = crypto.randomBytes(len).toString("base64url").slice(0, len);
        break;
      }
      default:
        reply = `Use ${prefix}fact, ${prefix}joke, ${prefix}reverse, ${prefix}encode, ${prefix}uuid`;
    }

    await sock.sendMessage(jid, { text: reply }, { quoted: msg });
  }
};
