const { writeMode } = require("../lib/modeStore");

module.exports = {
  name: "mode",
  aliases: ["botmode"],
  category: "owner",
  ownerOnly: true,
  description: "Switch bot between public and private mode",

  async execute(sock, msg, ctx) {
    const { jid, args, runtime, config } = ctx;
    const next = (args[0] || "").toLowerCase();

    if (!["public", "private"].includes(next)) {
      await sock.sendMessage(
        jid,
        {
          text:
            `*SHAHZAD MD Mode*\n` +
            `موجودہ موڈ: *${(runtime?.mode || config.mode || "public").toUpperCase()}*\n\n` +
            `استعمال:\n` +
            `• \`.mode public\`\n` +
            `• \`.mode private\``
        },
        { quoted: msg }
      );
      return;
    }

    const saved = writeMode(next);
    if (runtime) runtime.mode = saved;

    await sock.sendMessage(
      jid,
      {
        text:
          saved === "private"
            ? "بوٹ *PRIVATE* موڈ میں چلا گیا ہے۔ اب صرف مالک کی بات مانے گا اور کسی اور کو ریپلائی یا ری ایکٹ نہیں دے گا۔"
            : "بوٹ *PUBLIC* موڈ میں آ گیا ہے۔ اب سب صارفین کمانڈز استعمال کر سکتے ہیں۔"
      },
      { quoted: msg }
    );
  }
};
