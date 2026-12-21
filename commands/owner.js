const config = require("../config");
const { getPoolForCategory, pickRandomItem, sendVoiceSafe } = require("../lib/voiceHelper");

const DEFAULT_CHANNEL_URL = "https://whatsapp.com/channel/0029Vb9kgmeId7nQ2BCcte22";

let lastOwnerVoice = "";

module.exports = {
  name: "owner",
  aliases: ["admin", "creator"],
  category: "owner",
  description: "Show owner info, channel/group links, and voice note",

  async execute(sock, msg, ctx = {}) {
    const jid = ctx?.jid || msg?.key?.remoteJid;
    if (!jid) return;

    const ownerName = config.ownerName || process.env.OWNER_NAME || "SHAHZAD ZAKHMI";
    const ownerNumber =
      (Array.isArray(config.ownerNumbers) && config.ownerNumbers[0]) ||
      config.ownerContact ||
      process.env.OWNER_NUMBER ||
      "SET_OWNER_NUMBER_IN_RAILWAY_ENV";
    const channelUrl = (
      config.channelUrl ||
      process.env.CHANNEL_URL ||
      DEFAULT_CHANNEL_URL
    ).trim();
    const groupUrl = process.env.GROUP_URL || process.env.GROUP_LINK || "Not set";

    const text = [
      `👑 *${config.botName || "SHAHZAD MD"} — OWNER*`,
      `• Name: ${ownerName}`,
      `• Number: ${ownerNumber}`,
      `• Channel: ${channelUrl}`,
      `• Group: ${groupUrl}`
    ].join("\n");

    await sock.sendMessage(jid, { text }, { quoted: msg });

    const pool = getPoolForCategory("owner");
    const voice = pickRandomItem(pool, lastOwnerVoice);
    if (voice) {
      lastOwnerVoice = voice;
      const ok = await sendVoiceSafe(sock, jid, msg, voice, { ptt: true });
      if (!ok) {
        await sock.sendMessage(jid, { text: "⚠️ Owner وائس بھیجنے میں مسئلہ آیا۔" }, { quoted: msg });
      }
    }
  }
};
