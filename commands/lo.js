const { getPoolForCategory, pickRandomItem, sendVoiceSafe } = require("../lib/voiceHelper");

module.exports = {
  name: "lo",
  aliases: ["lovoice"],
  category: "audio",
  description: "Send voice note for .lo",

  async execute(sock, msg, ctx) {
    const jid = ctx?.jid || msg?.key?.remoteJid;
    if (!jid) return;

    const pool = getPoolForCategory("lo");
    const voice = pickRandomItem(pool);
    if (!voice) {
      await sock.sendMessage(jid, { text: "`.lo` کے لیے وائس سیٹ نہیں ہے۔" }, { quoted: msg });
      return;
    }
    await sendVoiceSafe(sock, jid, msg, voice, { ptt: true });
  }
};
