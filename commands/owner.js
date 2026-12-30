const config = require("../config");
const {
  getPoolForCategory,
  pickRandomItem,
  sendVoiceSafe
} = require("../lib/voiceHelper");

const DEFAULT_SUPPORT_NUMBER = "03067293211";
const DEFAULT_CHANNEL_URL =
  "https://whatsapp.com/channel/0029Vb9kgmeId7nQ2BCcte22";

let lastOwnerVoice = "";

function normalizeDisplayNumber(value) {
  const raw = String(value || "").trim();
  if (!raw) return DEFAULT_SUPPORT_NUMBER;

  const digits = raw.replace(/\D/g, "");
  if (!digits) return DEFAULT_SUPPORT_NUMBER;

  if (digits.startsWith("92") && digits.length === 12) {
    return `0${digits.slice(2)}`;
  }

  return digits;
}

module.exports = {
  name: "owner",
  aliases: ["admin", "creator"],
  category: "owner",
  description: "Show SHAHZAD MD support contact and owner voice note",

  async execute(sock, msg, ctx = {}) {
    const jid = ctx?.jid || msg?.key?.remoteJid;
    if (!jid) return;

    const ownerName =
      config.ownerName ||
      process.env.OWNER_NAME ||
      "SHAHZAD ZAKHMI";

    // This is the public support contact, not the private personal number.
    const supportNumber = normalizeDisplayNumber(
      config.ownerContact ||
      process.env.OWNER_CONTACT ||
      DEFAULT_SUPPORT_NUMBER
    );

    const channelUrl = String(
      config.channelUrl ||
      process.env.CHANNEL_URL ||
      DEFAULT_CHANNEL_URL
    ).trim();

    const text = [
      `╭━━〔 ${config.botName || "SHAHZAD MD"} SUPPORT 〕━━╮`,
      "",
      `Owner: ${ownerName}`,
      `Support Number: ${supportNumber}`,
      `Official Channel: ${channelUrl}`,
      "",
      "For bot setup, errors, or technical support,",
      "please contact the support number above.",
      "",
      "╰━━━━━━━━━━━━━━━━━━━━╯"
    ].join("\n");

    await sock.sendMessage(
      jid,
      { text },
      { quoted: msg }
    );

    // Keep the existing .owner voice-note feature enabled.
    try {
      const pool = getPoolForCategory("owner");
      const voice = pickRandomItem(pool, lastOwnerVoice);

      if (voice) {
        const sent = await sendVoiceSafe(
          sock,
          jid,
          msg,
          voice,
          { ptt: true }
        );

        if (sent) {
          lastOwnerVoice = voice;
        } else {
          await sock.sendMessage(
            jid,
            { text: "The owner voice note could not be sent. Please check the audio file." },
            { quoted: msg }
          ).catch(() => {});
        }
      }
    } catch (error) {
      console.error("[OWNER VOICE ERROR]", error?.stack || error);

      await sock.sendMessage(
        jid,
        { text: "The owner voice note could not be loaded. Please check the voice settings." },
        { quoted: msg }
      ).catch(() => {});
    }
  }
};
