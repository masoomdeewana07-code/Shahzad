module.exports = {
  name: "upper",
  aliases: ["lower", "reverse", "count"],
  category: "tools",
  description: "Text formatting and counting commands",

  async execute(sock, msg, ctx) {
    const jid = ctx?.jid || msg?.key?.remoteJid;
    if (!jid) return;

    const cmd = String(ctx?.commandName || "upper").toLowerCase();
    const text = String(ctx?.argsText || (ctx?.args || []).join(" ") || "").trim();

    if (!text) {
      await sock.sendMessage(jid, { text: `استعمال: \`.${cmd} اپنا ٹیکسٹ\`` }, { quoted: msg });
      return;
    }

    if (cmd === "lower") {
      await sock.sendMessage(jid, { text: text.toLowerCase() }, { quoted: msg });
      return;
    }

    if (cmd === "reverse") {
      const rev = Array.from(text).reverse().join("");
      await sock.sendMessage(jid, { text: rev }, { quoted: msg });
      return;
    }

    if (cmd === "count") {
      const chars = Array.from(text).length;
      const words = text.split(/\s+/).filter(Boolean).length;
      await sock.sendMessage(
        jid,
        { text: `📊 *Characters:* ${chars}\n📝 *Words:* ${words}` },
        { quoted: msg }
      );
      return;
    }

    await sock.sendMessage(jid, { text: text.toUpperCase() }, { quoted: msg });
  }
};
