
const {
  removeVoiceFromCategory
} = require("../lib/voiceHelper");

const VALID_CATEGORIES = ["me", "owner", "lo", "menu"];

module.exports = {
  name: "delvoice",
  aliases: ["removevoice", "deletevoice"],
  category: "owner",
  ownerOnly: true,

  description: "Delete a saved voice from a voice category",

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

      const target = args.slice(1).join(" ").trim();

      if (!VALID_CATEGORIES.includes(category)) {
        return send(
          "❌ Invalid voice category.\n\n" +
          "Available categories:\n" +
          "• me\n• owner\n• lo\n• menu\n\n" +
          "Example: `.delvoice me 1`"
        );
      }

      if (!target) {
        return send(
          "╭━━〔 🗑️ DELETE VOICE 〕━━╮\n\n" +
          "Usage:\n" +
          "`.delvoice me 1`\n" +
          "`.delvoice owner 2`\n" +
          "`.delvoice lo filename.opus`\n" +
          "`.delvoice menu filename.mp3`\n\n" +
          "You can delete a voice by its number or filename.\n\n" +
          "╰━━━━━━━━━━━━━━━━━━━━╯"
        );
      }

      if (typeof removeVoiceFromCategory !== "function") {
        throw new Error(
          "removeVoiceFromCategory is not available in voiceHelper."
        );
      }

      const result = await removeVoiceFromCategory(
        category,
        target
      );

      if (!Array.isArray(result)) {
        throw new Error(
          "Voice helper returned an invalid result."
        );
      }

      await send(
        "╭━━〔 ✅ VOICE DELETED 〕━━╮\n\n" +
        `📂 Category: ${category}\n` +
        `🗑️ Removed: ${target}\n` +
        `🎵 Remaining: ${result.length}\n\n` +
        "SHAHZAD MD Voice Manager\n\n" +
        "╰━━━━━━━━━━━━━━━━━━━━╯"
      );

    } catch (error) {
      console.error("[DELVOICE ERROR]", error);

      await send(
        "❌ Unable to delete the voice.\n" +
        "Please check the category, voice number or filename."
      );
    }
  }
};
