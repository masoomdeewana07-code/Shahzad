
const { ensureVoiceDb } = require("../lib/voiceHelper");

const VALID_CATEGORIES = ["me", "owner", "lo", "menu"];

module.exports = {
  name: "listvoice",
  aliases: ["voices", "showvoice"],
  category: "owner",
  ownerOnly: true,

  description: "List saved voices by category",

  async execute(sock, msg, ctx = {}) {
    const jid = ctx?.jid || msg?.key?.remoteJid;
    if (!jid) return;

    const send = async text => {
      return sock.sendMessage(
        jid,
        { text },
        { quoted: msg }
      );
    };

    try {
      const args = Array.isArray(ctx.args)
        ? ctx.args
        : String(ctx.argsText || "").trim().split(/\s+/);

      const category = String(
        args[0] || "me"
      ).toLowerCase().trim();

      if (!VALID_CATEGORIES.includes(category)) {
        return send(
          "❌ Invalid category.\n\n" +
          "Available: me, owner, lo, menu\n\n" +
          "Example: `.listvoice me`"
        );
      }

      if (typeof ensureVoiceDb !== "function") {
        throw new Error("ensureVoiceDb is not available.");
      }

      const db = await ensureVoiceDb();
      const list = Array.isArray(db?.[category])
        ? db[category]
        : [];

      const body = list.length
        ? list.map((voice, index) =>
            `${index + 1}. ${String(voice)}`
          ).join("\n")
        : "No saved voices found.";

      return send(
        `╭━━〔 🎵 ${category.toUpperCase()} VOICES 〕━━╮\n\n` +
        `${body}\n\n` +
        `📊 Total: ${list.length}\n` +
        `╰━━━━━━━━━━━━━━━━━━━━╯\n` +
        `SHAHZAD MD`
      );

    } catch (error) {
      console.error("[LISTVOICE ERROR]", error);

      return send(
        "❌ Could not load saved voices. Check voiceHelper.js."
      );
    }
  }
};
