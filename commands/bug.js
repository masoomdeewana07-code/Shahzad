// commands/bug.js
module.exports = {
  name: "bug",
  aliases: ["report"],
  category: "support",
  description: "Report a bug",

  async execute(sock, msg, ctx) {
    const jid = ctx?.jid || msg?.key?.remoteJid;
    const detail = (ctx?.argsText || "").trim();
    if (!detail) {
      await sock.sendMessage(jid, { text: "استعمال: `.bug کمانڈ یا مسئلے کی تفصیل`" }, { quoted: msg });
      return;
    }
    console.log(`[BUG REPORT] from=${ctx?.senderJid || "unknown"} detail=${detail}`);
    await sock.sendMessage(jid, { text: "✅ آپ کی بگ رپورٹ ریکارڈ ہو گئی ہے۔" }, { quoted: msg });
  }
};
