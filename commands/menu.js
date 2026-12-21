const config = require("../config");
const { getPoolForCategory, pickRandomItem, sendVoiceSafe } = require("../lib/voiceHelper");

const READ_MORE = "\u200b".repeat(4000);
let lastMenuVoice = "";

module.exports = {
  name: "menu",
  aliases: ["help", "list"],
  category: "general",
  description: "Show bot commands menu with Read More and voice note",

  async execute(sock, msg, ctx = {}) {
    const jid = ctx?.jid || msg?.key?.remoteJid;
    if (!jid) return;

    const prefix = ctx?.prefix || config.prefix || ".";
    const botName = config.botName || "SHAHZAD MD";
    const ownerName = config.ownerName || process.env.OWNER_NAME || "SHAHZAD ZAKHMI";

    const text = [
      `🤖 *${botName} MENU*`,
      `👑 Owner: ${ownerName}`,
      `⚙️ Prefix: *${prefix}*`,
      "",
      `📖 *Read More*${READ_MORE}`,
      "",
      "📌 *General & Owner*",
      `• ${prefix}menu — کمانڈ لسٹ`,
      `• ${prefix}owner — مالک کی معلومات`,
      `• ${prefix}love — ریپلائی پر شعر + وائس`,
      "",
      "🎙️ *Audio & Voice*",
      `• ${prefix}me — رینڈم وائس نوٹ`,
      `• ${prefix}tomp3 — آڈیو/ویڈیو سے MP3`,
      `• ${prefix}audioconvert — آڈیو کنورٹر`,
      "",
      "🖼️ *Media & Tools*",
      `• ${prefix}sticker — اسٹیکر / ساؤنڈ اسٹیکر`,
      `• ${prefix}vv — View Once کھولیں`,
      `• ${prefix}play — گانا ڈاؤن لوڈ`,
      `• ${prefix}movie — مووی سرچ/ڈاؤن لوڈ`
    ].join("\n");

    await sock.sendMessage(jid, { text }, { quoted: msg });

    const pool = getPoolForCategory("menu");
    const voice = pickRandomItem(pool, lastMenuVoice);
    if (voice) {
      lastMenuVoice = voice;
      const ok = await sendVoiceSafe(sock, jid, msg, voice, { ptt: true });
      if (!ok) {
        await sock.sendMessage(jid, { text: "⚠️ Menu وائس بھیجنے میں مسئلہ آیا۔" }, { quoted: msg });
      }
    }
  }
};
