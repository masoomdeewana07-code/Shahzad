
module.exports = {
  name: "addvoice",
  aliases: ["tip", "mashwara", "nasihat"],
  category: "utility",
  description: "Get useful daily advice and positive tips",

  async execute(sock, msg, ctx = {}) {
    const jid = ctx?.jid || msg?.key?.remoteJid;
    if (!jid) return;

    const adviceList = [
      "Never give up on your goals. Consistency creates success.",
      "Think before you speak. Words can build or break relationships.",
      "Respect everyone, but never lose your self-respect.",
      "Learn something new every day. Knowledge is your strength.",
      "Do not compare your journey with someone else's journey.",
      "Stay patient. Good things take time.",
      "Keep your promises. Trust is earned through actions.",
      "Admit your mistakes and learn from them.",
      "Choose your friends wisely. Good company helps you grow.",
      "Work hard, stay humble, and let your results speak.",
      "Protect your time. It is one of your most valuable resources.",
      "A calm mind makes better decisions.",
      "Be kind, even when you disagree with someone.",
      "Do not let one bad day define your whole life.",
      "Save money, avoid unnecessary expenses, and plan ahead.",
      "Listen carefully before giving an answer.",
      "Focus on what you can control.",
      "Success is not instant. Keep improving step by step.",
      "Forgive when you can, but learn from every experience.",
      "Your character matters more than your reputation."
    ];

    try {
      const advice =
        adviceList[Math.floor(Math.random() * adviceList.length)];

      await sock.sendMessage(
        jid,
        {
          text:
            "╭━━〔 💡 SHAHZAD MD ADVICE 〕━━╮\n\n" +
            `✨ ${advice}\n\n` +
            "🌟 Stay positive. Keep growing.\n\n" +
            "╰━━━━━━━━━━━━━━━━━━━━╯"
        },
        { quoted: msg }
      );
    } catch (error) {
      console.error("[ADDVOICE COMMAND ERROR]", error);

      try {
        await sock.sendMessage(
          jid,
          {
            text: "Unable to send advice right now. Please try again."
          },
          { quoted: msg }
        );
      } catch {}
    }
  }
};
