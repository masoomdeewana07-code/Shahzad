const fs = require("fs");
const path = require("path");
const {
  AUDIO_DIR,
  addVoiceToCategory
} = require("../lib/voiceHelper");

module.exports = {
  name: "addvoice",
  aliases: ["listvoice", "delvoice"],
  category: "owner",
  ownerOnly: true,
  description: "Add a voice to me, owner, lo, or menu",

  async execute(sock, msg, ctx) {
    const jid = ctx?.jid || msg?.key?.remoteJid;
    if (!jid) return;

    const args = ctx?.args || [];
    const category = String(args[0] || "me").toLowerCase();

    if (!["me", "owner", "lo", "menu"].includes(category)) {
      await sock.sendMessage(
        jid,
        { text: "Usage: `.addvoice me|owner|lo|menu <url|filename>` ya audio ko reply karein." },
        { quoted: msg }
      );
      return;
    }

    let value = args.slice(1).join(" ").trim();
    const quotedAudio =
      msg?.message?.extendedTextMessage?.contextInfo?.quotedMessage?.audioMessage;

    if (!value && quotedAudio && typeof ctx?.downloadMedia === "function") {
      const buf = await ctx.downloadMedia();
      if (buf && Buffer.isBuffer(buf)) {
        fs.mkdirSync(AUDIO_DIR, { recursive: true });
        const ext = quotedAudio.mimetype?.includes("ogg") || quotedAudio.ptt ? "opus" : "mp3";
        const filename = `wa_${Date.now()}.${ext}`;
        fs.writeFileSync(path.join(AUDIO_DIR, filename), buf);
        value = filename;
      }
    }

    if (!value) {
      await sock.sendMessage(
        jid,
        { text: "Voice link/file name dein ya kisi audio/voice note ko reply karein." },
        { quoted: msg }
      );
      return;
    }

    const next = addVoiceToCategory(category, value);
    await sock.sendMessage(
      jid,
      { text: `Added to *${category}*. Total: ${next.length}` },
      { quoted: msg }
    );
  }
};
