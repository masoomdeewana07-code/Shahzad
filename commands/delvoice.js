const { removeVoiceFromCategory } = require("../lib/voiceHelper");

module.exports = {
  name: "delvoice",
  category: "owner",
  ownerOnly: true,
  description: "Delete a voice by number or value from me, owner, lo, or menu",

  async execute(sock, msg, ctx) {
    const jid = ctx?.jid || msg?.key?.remoteJid;
    if (!jid) return;

    const args = ctx?.args || [];
    const category = String(args[0] || "me").toLowerCase();
    const target = args.slice(1).join(" ").trim();

    if (!["me", "owner", "lo", "menu"].includes(category) || !target) {
      await sock.sendMessage(
        jid,
        { text: "Usage: `.delvoice me|owner|lo|menu <number|value>`" },
        { quoted: msg }
      );
      return;
    }

    const next = removeVoiceFromCategory(category, target);
    await sock.sendMessage(
      jid,
      { text: `Deleted from *${category}*. Remaining: ${next.length}` },
      { quoted: msg }
    );
  }
};
