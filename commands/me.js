
const {
  getPoolForCategory,
  pickRandomItem,
  sendVoiceSafe
} = require("../lib/voiceHelper");

let lastVoice = "";

module.exports = {
  name: "me",
  aliases: ["voice", "myvoice"],
  category: "audio",
  description: "Send a random personal voice note",

  async execute(sock, msg, ctx = {}) {
    const jid = ctx.jid || msg?.key?.remoteJid;

    if (!jid) return;

    try {
      const pool = getPoolForCategory("me");

      console.log(`[ME] Available voice files: ${pool.length}`);

      if (!pool.length) {
        await sock.sendMessage(
          jid,
          {
            text: "No ME voice files found. Check assets/audio and database/voices.json."
          },
          { quoted: msg }
        );
        return;
      }

      const selected = pickRandomItem(pool, lastVoice);

      if (!selected) {
        await sock.sendMessage(
          jid,
          { text: "No voice file could be selected." },
          { quoted: msg }
        );
        return;
      }

      const sent = await sendVoiceSafe(
        sock,
        jid,
        msg,
        selected,
        { ptt: true }
      );

      if (!sent) {
        await sock.sendMessage(
          jid,
          {
            text: "Voice delivery failed. Check the audio file and FFmpeg installation."
          },
          { quoted: msg }
        );
        return;
      }

      lastVoice = selected;

      console.log(`[ME] Voice sent: ${selected}`);

    } catch (error) {
      console.error("[ME COMMAND ERROR]", error);

      await sock.sendMessage(
        jid,
        {
          text: `ME command failed: ${error?.message || "Unknown error"}`
        },
        { quoted: msg }
      ).catch(() => {});
    }
  }
};
