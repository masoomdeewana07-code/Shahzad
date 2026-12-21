const crypto = require("crypto");

function safeEvalMath(expr) {
  const cleaned = String(expr || "").replace(/\s+/g, "");
  if (!cleaned || !/^[0-9+\-*/().%^]+$/.test(cleaned)) {
    throw new Error("Sirf numbers aur + - * / ( ) % allowed hain.");
  }
  const normalized = cleaned.replace(/\^/g, "**");
  // eslint-disable-next-line no-new-func
  const result = Function(`"use strict"; return (${normalized});`)();
  if (typeof result !== "number" || !Number.isFinite(result)) {
    throw new Error("Invalid math result.");
  }
  return result;
}

module.exports = {
  name: "calc",
  aliases: ["say", "jid", "uuid"],
  category: "tools",
  description: "Math calculator, echo text, JID info, and UUID generator",

  async execute(sock, msg, ctx) {
    const jid = ctx?.jid || msg?.key?.remoteJid;
    if (!jid) return;

    const cmd = String(ctx?.commandName || "calc").toLowerCase();
    const text = String(ctx?.argsText || (ctx?.args || []).join(" ") || "").trim();

    if (cmd === "uuid") {
      await sock.sendMessage(jid, { text: `🆔 ${crypto.randomUUID()}` }, { quoted: msg });
      return;
    }

    if (cmd === "jid") {
      const sender = ctx?.senderJid || msg?.key?.participant || msg?.key?.remoteJid || "unknown";
      await sock.sendMessage(
        jid,
        { text: `📍 *Chat JID:* ${jid}\n👤 *Sender:* ${sender}` },
        { quoted: msg }
      );
      return;
    }

    if (cmd === "say") {
      if (!text) {
        await sock.sendMessage(jid, { text: "Usage: `.say aapka text`" }, { quoted: msg });
        return;
      }
      await sock.sendMessage(jid, { text });
      return;
    }

    if (!text) {
      await sock.sendMessage(jid, { text: "Usage: `.calc 25 * 4 + 10`" }, { quoted: msg });
      return;
    }

    try {
      const ans = safeEvalMath(text);
      await sock.sendMessage(jid, { text: `🧮 ${text} = *${ans}*` }, { quoted: msg });
    } catch (err) {
      await sock.sendMessage(jid, { text: `⚠️ ${err.message}` }, { quoted: msg });
    }
  }
};
