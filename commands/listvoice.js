const { ensureVoiceDb } = require("../lib/voiceHelper");

module.exports = {
  name: "listvoice",
  category: "owner",
  ownerOnly: true,
  description: "List saved voices for me, owner, lo, or menu",

  async execute(sock, msg, ctx) {
    const jid = ctx?.jid || msg?.key?.remoteJid;
    if (!jid) return;

    const category = String((ctx?.args || [])[0] || "me").toLowerCase();
    if (!["me", "owner", "lo", "menu"].includes(category)) {
      await sock.sendMessage(
        jid,
        { text: "Usage: `.listvoice me|owner|lo|menu`" },
        { quoted: msg }
      );
      return;
    }

    const db = ensureVoiceDb();
    const list = db[category] || [];
    const body = list.length ? list.map((v, i) => `${i + 1}. ${v}`).join("\n") : "Khali";

    await sock.sendMessage(
      jid,
      { text: `*${category.toUpperCase()} Voices*\n${body}` },
      { quoted: msg }
    );
  }
};
