
const {
  normalizePhone,
  sanitizeSessionId
} = require("../lib/sessionManager");

function getVerifiedSenderNumber(msg, ctx) {
  const candidates = [
    ctx?.senderJid,
    ctx?.sender,
    msg?.key?.participantPn,
    msg?.key?.participantAlt,
    msg?.key?.participant,
    msg?.key?.remoteJid
  ].filter(Boolean);

  for (const value of candidates) {
    const jid = String(value);

    if (
      !jid.includes("@s.whatsapp.net") &&
      !jid.includes("@c.us")
    ) {
      continue;
    }

    const number = normalizePhone(
      jid.split("@")[0].split(":")[0]
    );

    if (/^[1-9]\d{7,14}$/.test(number)) {
      return number;
    }
  }

  return "";
}

module.exports = {
  name: "pair",
  aliases: ["paircode"],
  category: "account",
  description: "Pair your own WhatsApp account",
  ownerOnly: false,
  groupOnly: false,
  cooldownMs: 30000,

  async execute(sock, msg, ctx = {}) {
    const chatJid = ctx.jid || msg?.key?.remoteJid;

    if (!chatJid) return;

    const isGroup = chatJid.endsWith("@g.us");

    const senderNumber = getVerifiedSenderNumber(msg, ctx);

    if (!senderNumber) {
      await sock.sendMessage(
        chatJid,
        {
          text: "I could not verify your WhatsApp number. Please try again."
        },
        { quoted: msg }
      ).catch(() => {});
      return;
    }

    const suppliedNumber = normalizePhone(
      ctx.argsText || (ctx.args || []).join(" ")
    );

    if (
      suppliedNumber &&
      suppliedNumber !== senderNumber
    ) {
      await sock.sendMessage(
        chatJid,
        {
          text: "You can only pair the WhatsApp account sending this command."
        },
        { quoted: msg }
      ).catch(() => {});
      return;
    }

    const runtime = ctx.runtime || {};
    const manager = runtime.sessionManager;
    const handlers = runtime.handlers || {};

    if (
      !runtime.ready ||
      !manager ||
      typeof manager.requestPairingCode !== "function"
    ) {
      await sock.sendMessage(
        chatJid,
        {
          text: "Pairing service is not ready. Please try again later."
        },
        { quoted: msg }
      ).catch(() => {});
      return;
    }

    const sessionId = sanitizeSessionId(
      `user_${senderNumber}`
    );

    if (!sessionId) {
      await sock.sendMessage(
        chatJid,
        { text: "Unable to create a valid session." },
        { quoted: msg }
      ).catch(() => {});
      return;
    }

    if (manager.hasSavedCreds?.(sessionId)) {
      await sock.sendMessage(
        chatJid,
        {
          text: "This number already has a saved WhatsApp session."
        },
        { quoted: msg }
      ).catch(() => {});
      return;
    }

    const stats = manager.getStats?.() || {};
    const maxSessions = Number(manager.maxSessions || 0);

    if (
      maxSessions > 0 &&
      Number(stats.activeSessions || 0) >= maxSessions
    ) {
      await sock.sendMessage(
        chatJid,
        {
          text: "The bot has reached its configured session capacity. Please try again later."
        },
        { quoted: msg }
      ).catch(() => {});
      return;
    }

    try {
      const code = await manager.requestPairingCode(
        sessionId,
        senderNumber,
        handlers
      );

      const pairingMessage = [
        "✨ SHAHZAD MD — PAIRING CODE",
        "",
        `Number: +${senderNumber}`,
        "",
        "YOUR PAIRING CODE",
        "```",
        code,
        "```",
        "",
        "1. Open WhatsApp on your phone.",
        "2. Open Linked Devices.",
        "3. Select Link a Device.",
        "4. Enter the pairing code.",
        "",
        "Never share this code with anyone.",
        ...(isGroup ? ["WARNING: Everyone in this group can see this code."] : [])
      ].join("\n");

      // Send the pairing code only to the chat where .pair was used.
      await sock.sendMessage(
        chatJid,
        { text: pairingMessage },
        { quoted: msg }
      );

    } catch (error) {
      console.error(
        "[PAIR COMMAND ERROR]",
        error?.stack || error
      );

      await sock.sendMessage(
        chatJid,
        {
          text: "Pairing failed. Please try again later."
        },
        { quoted: msg }
      ).catch(() => {});
    }
  }
};
