const fs = require("fs");
const path = require("path");
const {
  AUDIO_DIR,
  ensureVoiceDb,
  addVoiceToCategory,
  removeVoiceFromCategory
} = require("../lib/voiceHelper");

module.exports = {
  name: "addvoice",
  aliases: ["delvoice", "listvoice"],
  category: "owner",
  ownerOnly: true,
  description: "Manage dynamic voices for me, owner, lo, and menu from WhatsApp",

  async execute(sock, msg, ctx) {
    const jid = ctx?.jid || msg?.key?.remoteJid;
    if (!jid) return;

    const cmd = (ctx?.commandName || "addvoice").toLowerCase();
    const args = ctx?.args || [];
    const category = String(args[0] || "me").toLowerCase();

    if (!["me", "owner", "lo", "menu"].includes(category)) {
      await sock.sendMessage(
        jid,
        {
          text: [
            "*Voice Manager*",
            "• `.addvoice me <url|filename>` (یا کسی آڈیو/وائس کو ریپلائی کر کے `.addvoice me`)",
            "• `.listvoice me|owner|lo|menu`",
            "• `.delvoice me <number|value>`"
          ].join("\n")
        },
        { quoted: msg }
      );
      return;
    }

    if (cmd === "listvoice") {
      const db = ensureVoiceDb();
      const list = db[category] || [];
      const body = list.length ? list.map((v, i) => `${i + 1}. ${v}`).join("\n") : "خالی";
      await sock.sendMessage(jid, { text: `*${category.toUpperCase()} Voices*\n${body}` }, { quoted: msg });
      return;
    }

    if (cmd === "delvoice") {
      const target = args.slice(1).join(" ").trim();
      if (!target) {
        await sock.sendMessage(jid, { text: "نمبر یا ویلیو دیں: `.delvoice me 1`" }, { quoted: msg });
        return;
      }
      const next = removeVoiceFromCategory(category, target);
      await sock.sendMessage(jid, { text: `Removed. ${category} count: ${next.length}` }, { quoted: msg });
      return;
    }

    let value = args.slice(1).join(" ").trim();
    const quotedAudio = msg?.message?.extendedTextMessage?.contextInfo?.quotedMessage?.audioMessage;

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
      await sock.sendMessage(jid, { text: "وائس لنک/فائل نام دیں یا آڈیو کو ریپلائی کریں۔" }, { quoted: msg });
      return;
    }

    const next = addVoiceToCategory(category, value);
    await sock.sendMessage(jid, { text: `Added to *${category}*. Total: ${next.length}` }, { quoted: msg });
  }
};
