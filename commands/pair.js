
const {
  normalizePhone,
  sanitizeSessionId
} = require("../lib/sessionManager");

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
    const senderJid =
      ctx.senderJid ||
      ctx.sender ||
      msg?.key?.participant ||
      chatJid;

    if (!chatJid || !senderJid) return;

    const senderNumber = normalizePhone(
      String(senderJid).split("@")[0].split(":")[0]
    );

    const suppliedNumber = normalizePhone(
      ctx.argsText || (ctx.args || []).join(" ")
    );

    const phone = suppliedNumber || senderNumber;

    if (!/^\d{10,15}$/.test(senderNumber)) {
      await sock.sendMessage(chatJid, {
        text: "Your WhatsApp number could not be verified."
      }, { quoted: msg }).catch(() => {});
      return;
    }

    if (phone !== senderNumber) {
      await sock.sendMessage(chatJid, {
        text: "For account security, you can only pair your own WhatsApp number."
      }, { quoted: msg }).catch(() => {});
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
      await sock.sendMessage(chatJid, {
        text: "Pairing service is not ready. Please try again later."
      }, { quoted: msg }).catch(() => {});
      return;
    }

    const sessionId = sanitizeSessionId(`user_${phone}`);

    if (!sessionId) {
      await sock.sendMessage(chatJid, {
        text: "Unable to create a valid session."
      }, { quoted: msg }).catch(() => {});
      return;
    }

    if (manager.hasSavedCreds(sessionId)) {
      await sock.sendMessage(chatJid, {
        text: "This number already has a saved WhatsApp session."
      }, { quoted: msg }).catch(() => {});
      return;
    }

    const maxSessions = Number(manager.maxSessions || 0);
    const stats = manager.getStats?.() || {};

    if (
      maxSessions > 0 &&
      Number(stats.activeSessions || 0) >= maxSessions
    ) {
      await sock.sendMessage(chatJid, {
        text: "The bot has reached its configured session capacity. Please try again later."
      }, { quoted: msg }).catch(() => {});
      return;
    }

    try {
      const code = await manager.requestPairingCode(
        sessionId,
        phone,
        handlers
      );

      const privateJid = `${senderNumber}@s.whatsapp.net`;

      await sock.sendMessage(privateJid, {
        text: [
          "✨ SHAHZAD MD — PAIRING CODE",
          "",
          `Number: +${phone}`,
          "",
          "YOUR PAIRING CODE",
          "```text",
          code,
          "```",
          "",
          "1. Open WhatsApp on your phone.",
          "2. Open Linked Devices.",
          "3. Select Link a Device.",
          "4. Enter the pairing code.",
          "",
          "Never share this code with anyone."
        ].join("\n")
      });

      if (chatJid.endsWith("@g.us")) {
        await sock.sendMessage(chatJid, {
          text: "Your pairing code has been sent to your private WhatsApp chat."
        }, { quoted: msg }).catch(() => {});
      }
    } catch (error) {
      console.error("[PAIR COMMAND ERROR]", error?.stack || error);

      await sock.sendMessage(chatJid, {
        text: `Pairing failed: ${error?.message || "Unknown error"}`
      }, { quoted: msg }).catch(() => {});
    }
  }
};
