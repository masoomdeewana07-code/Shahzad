const config = require("../config");

const {
  getPoolForCategory,
  pickRandomItem,
  sendVoiceSafe
} = require("../lib/voiceHelper");

const CHANNEL_URL =
  "https://whatsapp.com/channel/0029Vb9kgmeId7nQ2BCcte22";

const SUPPORT_NUMBER = "03067293211";

let lastOwnerVoice = "";

module.exports = {
  name: "owner",
  aliases: ["admin", "creator"],
  category: "owner",
  description: "Show SHAHZAD MD owner and support information",

  async execute(sock, msg, ctx = {}) {
    const jid = ctx?.jid || msg?.key?.remoteJid;
    if (!jid) return;

    const ownerName =
      config.ownerName ||
      process.env.OWNER_NAME ||
      "SHAHZAD ZAKHMI";

    const text = [
      "╭━━〔 👑 SHAHZAD MD 〕━━╮",
      "",
      `Bot Name: ${config.botName || "SHAHZAD MD"}`,
      `Created By: ${ownerName}`,
      "",
      "╭━━〔 OFFICIAL SUPPORT 〕━━╮",
      `Support: ${SUPPORT_NUMBER}`,
      "",
      "╭━━〔 OFFICIAL CHANNEL 〕━━╮",
      "Follow Shahzad Zakhmi:",
      CHANNEL_URL,
      "",
      "For technical help, contact our support number.",
      "",
      "╰━━━━━━━━━━━━━━━━━━━━╯"
    ].join("\n");

    await sock.sendMessage(
      jid,
      { text },
      { quoted: msg }
    );

    // Preserve the existing owner voice note.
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
          console.error("[OWNER VOICE] Failed to send owner voice.");
        }
      } else {
        console.error("[OWNER VOICE] No owner voice file found.");
      }
    } catch (error) {
      console.error("[OWNER VOICE ERROR]", error?.stack || error);
    }
  }
};
