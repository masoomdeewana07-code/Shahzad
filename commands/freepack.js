const FACTS = [
  "Honey never spoils when sealed properly.",
  "Octopuses have three hearts and blue blood.",
  "A day on Venus is longer than its year."
];

const JOKES = [
  "Why did the developer go broke? Because he used up all his cache.",
  "My code works and I have no idea why."
];

module.exports = {
  name: "freepack",
  aliases: [
    "fact",
    "joke",
    "rate"
  ],
  category: "tools",
  description: "Built-in fun and text utilities",

  async execute(sock, msg, ctx = {}) {
    const jid = ctx.jid || msg?.key?.remoteJid;
    if (!jid) return;

    const prefix = ctx.prefix || ".";
    const cmd = String(
      ctx.commandName || ctx.command || "freepack"
    ).toLowerCase().replace(/^\./, "");

    const args = String(
      ctx.argsText ||
      (Array.isArray(ctx.args) ? ctx.args.join(" ") : "")
    ).trim();

    let reply = "";

    switch (cmd) {
      case "fact": {
        const fact = FACTS[
          Math.floor(Math.random() * FACTS.length)
        ];

        reply = `💡 *FACT*\n\n${fact}`;
        break;
      }

      case "joke": {
        const joke = JOKES[
          Math.floor(Math.random() * JOKES.length)
        ];

        reply = `😂 *JOKE*\n\n${joke}`;
        break;
      }

      case "rate": {
        const subject = args || "This";
        const score = Math.floor(Math.random() * 11);

        reply = `⭐ ${subject} is rated *${score}/10*`;
        break;
      }

      default:
        reply =
          "*FREEPACK COMMANDS*\n\n" +
          `${prefix}fact\n` +
          `${prefix}joke\n` +
          `${prefix}rate <text>`;
    }

    await sock.sendMessage(
      jid,
      { text: reply },
      { quoted: msg }
    );
  }
};
