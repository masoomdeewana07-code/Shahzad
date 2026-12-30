
const {
  normalizePhone,
  sanitizeSessionId
} = require("../lib/sessionManager");

module.exports = {
  name: "pair",
  aliases: ["paircode"],
  category: "owner",
  description: "Generate a WhatsApp pairing code",
  ownerOnly: true,
  cooldownMs: 15000,

  async execute(sock, msg, ctx = {}) {
    const chatJid = ctx.jid || msg?.key?.remoteJid;
    const senderJid =
      ctx.senderJid ||
      ctx.sender ||
      msg?.key?.participant ||
      chatJid;

    if (!chatJid || !senderJid) return;

    if (!ctx.isOwner) {
      await sock.sendMessage(chatJid, {
        text: "This command is restricted to the bot owner."
      }, { quoted: msg }).catch(() => {});
      return;
    }

    const phone = normalizePhone(
      ctx.argsText || (ctx.args || []).join(" ")
    );

    if (!/^\d{10,15}$/.test(phone)) {
      await sock.sendMessage(chatJid, {
        text:
          "Usage: .pair 923001234567\n" +
          "Use the full international number without + or spaces."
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
        text: "Pairing service is not ready. Please try again shortly."
      }, { quoted: msg }).catch(() => {});
      return;
    }

    const sessionId = sanitizeSessionId(`pair_${phone}`);

    if (!sessionId) {
      await sock.sendMessage(chatJid, {
        text: "Unable to create a valid session ID."
      }, { quoted: msg }).catch(() => {});
      return;
    }

    if (
      typeof manager.hasSavedCreds === "function" &&
      manager.hasSavedCreds(sessionId)
    ) {
      await sock.sendMessage(chatJid, {
        text: "This number already has a saved session."
      }, { quoted: msg }).catch(() => {});
      return;
    }

    try {
      const code = await manager.requestPairingCode(
        sessionId,
        phone,
        handlers
      );

      const privateMessage = [
        "SHAHZAD MD — WHATSAPP PAIRING",
        "",
        `Number: +${phone}`,
        "",
        "PAIRING CODE",
        "```text",
        code,
        "```",
        "",
        "Open WhatsApp on that phone.",
        "Go to Linked Devices and select Link a Device.",
        "Enter the pairing code.",
        "",
        "Never share this code with anyone."
      ].join("\n");

      // Send the sensitive code privately.
      await sock.sendMessage(senderJid, {
        text: privateMessage
      });

      if (chatJid.endsWith("@g.us")) {
        await sock.sendMessage(chatJid, {
          text: "The pairing code has been sent to the owner's private chat."
        }, { quoted: msg }).catch(() => {});
      }

    } catch (error) {
      console.error("[PAIR COMMAND ERROR]", error?.stack || error);

      await sock.sendMessage(senderJid, {
        text: `Pairing failed: ${error?.message || "Unknown error"}`
      }).catch(() => {});
    }
  }
};
