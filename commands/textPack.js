
module.exports = {
  name: "upper",
  aliases: ["lower", "reverse", "count"],
  category: "tools",
  description: "Text formatting and counting commands",

  async execute(sock, msg, ctx = {}) {
    try {
      const jid = ctx.jid || msg?.key?.remoteJid;
      if (!jid) return;

      const cmd = String(ctx.commandName || "upper")
        .toLowerCase()
        .replace(/^\./, "");

      const args = Array.isArray(ctx.args) ? ctx.args.join(" ") : "";
      const text = String(ctx.argsText || args).trim();

      if (!["upper", "lower", "reverse", "count"].includes(cmd)) {
        return;
      }

      if (!text) {
        await sock.sendMessage(
          jid,
          { text: `Usage: .${cmd} your text` },
          { quoted: msg }
        );
        return;
      }

      let output;

      switch (cmd) {
        case "lower":
          output = text.toLowerCase();
          break;

        case "reverse":
          output = Array.from(text).reverse().join("");
          break;

        case "count": {
          const characters = Array.from(text).length;
          const words = text.split(/\s+/u).filter(Boolean).length;

          output =
            `📊 Characters: ${characters}\n` +
            `📝 Words: ${words}`;
          break;
        }

        case "upper":
        default:
          output = text.toUpperCase();
          break;
      }

      await sock.sendMessage(jid, { text: output }, { quoted: msg });

    } catch (error) {
      console.error("[TEXT PACK ERROR]", error);

      const jid = ctx?.jid || msg?.key?.remoteJid;
      if (jid) {
        await sock.sendMessage(
          jid,
          { text: "Text command failed. Please try again." },
          { quoted: msg }
        ).catch(() => {});
      }
    }
  }
};
