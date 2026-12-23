
const crypto = require("crypto");

function safeEvalMath(expression) {
  const input = String(expression || "").replace(/\s+/g, "");

  if (!input || input.length > 150) {
    throw new Error("Enter a valid math expression.");
  }

  if (!/^[0-9+\-*/().%^]+$/.test(input)) {
    throw new Error("Only numbers and math operators are allowed.");
  }

  let position = 0;

  function parseExpression() {
    let value = parseTerm();

    while (position < input.length) {
      const operator = input[position];

      if (operator !== "+" && operator !== "-") break;
      position++;

      const right = parseTerm();
      value = operator === "+" ? value + right : value - right;
    }

    return value;
  }

  function parseTerm() {
    let value = parsePower();

    while (position < input.length) {
      const operator = input[position];

      if (!["*", "/", "%"].includes(operator)) break;
      position++;

      const right = parsePower();

      if ((operator === "/" || operator === "%") && right === 0) {
        throw new Error("Cannot divide by zero.");
      }

      if (operator === "*") value *= right;
      if (operator === "/") value /= right;
      if (operator === "%") value %= right;
    }

    return value;
  }

  function parsePower() {
    let value = parseUnary();

    if (input[position] === "^") {
      position++;
      const exponent = parsePower();
      value = Math.pow(value, exponent);
    }

    return value;
  }

  function parseUnary() {
    if (input[position] === "+") {
      position++;
      return parseUnary();
    }

    if (input[position] === "-") {
      position++;
      return -parseUnary();
    }

    return parsePrimary();
  }

  function parsePrimary() {
    if (input[position] === "(") {
      position++;
      const value = parseExpression();

      if (input[position] !== ")") {
        throw new Error("Missing closing bracket.");
      }

      position++;
      return value;
    }

    const remaining = input.slice(position);
    const match = remaining.match(/^(?:\d+\.?\d*|\.\d+)/);

    if (!match) {
      throw new Error("Invalid math expression.");
    }

    position += match[0].length;
    return Number(match[0]);
  }

  const result = parseExpression();

  if (position !== input.length || !Number.isFinite(result)) {
    throw new Error("Invalid or out-of-range result.");
  }

  return result;
}

module.exports = {
  name: "calc",
  aliases: ["say", "jid", "uuid"],
  category: "tools",

  description: "Calculator, text reply, JID information and UUID generator",

  async execute(sock, msg, ctx = {}) {
    const jid = ctx?.jid || msg?.key?.remoteJid;
    if (!jid) return;

    const cmd = String(
      ctx?.commandName || "calc"
    ).toLowerCase();

    const text = String(
      ctx?.argsText ||
      (Array.isArray(ctx?.args) ? ctx.args.join(" ") : "")
    ).trim();

    const send = async (message, quoted = true) => {
      return sock.sendMessage(
        jid,
        { text: message },
        quoted ? { quoted: msg } : {}
      );
    };

    try {
      // UUID
      if (cmd === "uuid") {
        return send(
          `🆔 *UUID*\n\n${crypto.randomUUID()}`
        );
      }

      // JID INFORMATION
      if (cmd === "jid") {
        const sender =
          ctx?.senderJid ||
          msg?.key?.participant ||
          msg?.key?.remoteJid ||
          "Unknown";

        return send(
          "╭━━〔 📍 JID INFORMATION 〕━━╮\n\n" +
          `Chat JID:\n${jid}\n\n` +
          `Sender JID:\n${sender}\n\n` +
          "╰━━━━━━━━━━━━━━━━━━━━╯"
        );
      }

      // SAY
      if (cmd === "say") {
        if (!text) {
          return send("Usage: `.say Your text here`");
        }

        if (text.length > 3000) {
          return send("❌ Text is too long. Maximum 3000 characters.");
        }

        return send(text, false);
      }

      // CALCULATOR
      if (!text) {
        return send(
          "🧮 *CALCULATOR*\n\n" +
          "Examples:\n" +
          "• .calc 25 * 4 + 10\n" +
          "• .calc (50 + 20) / 2\n" +
          "• .calc 2 ^ 5\n" +
          "• .calc 100 % 7"
        );
      }

      const answer = safeEvalMath(text);

      return send(
        `🧮 *CALCULATOR RESULT*\n\n` +
        `${text} = *${answer}*\n\n` +
        "SHAHZAD MD"
      );

    } catch (error) {
      console.error("[CALC COMMAND ERROR]", error);

      return send(
        `⚠️ ${error.message || "Unable to process this command."}`
      );
    }
  }
};
