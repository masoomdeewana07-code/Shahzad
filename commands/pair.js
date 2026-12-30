
const {
  normalizePhone,
  sanitizeSessionId
} = require("../lib/sessionManager");

module.exports = {
  name: "pair",
  aliases: ["paircode"],
  category: "account",
  description: "Create a pairing code for your own WhatsApp number",
  ownerOnly: false,
  cooldownMs: 30000,

  async execute(sock, msg, ctx = {}) {
    const chatJid = ctx.jid || msg?.key?.remoteJid;
    const senderJid =
      ctx.senderJid ||
      ctx.sender ||
      msg?.key?.participant ||
      "";

    if (!chatJid || !senderJid) return;

    const senderNumber = normalizePhone(
      String(senderJid).split("@")[0].split(":")[0]
    );

    const suppliedNumber = normalizePhone(
      ctx.argsText || (ctx.args || []).join(" ")
    );

    const phone = suppliedNumber || senderNumber;

    if (!/^\d{10,15}$/.test(phone) || !/^\d{10,15}$/.test(senderNumber)) {
      await sock.sendMessage(chatJid, {
        text: "Unable to verify your WhatsApp number. Use .pair from your own WhatsApp account."
      }, { quoted: msg }).catch(() => {});
      return;
    }

    if (phone !== senderNumber) {
      await sock.sendMessage(chatJid, {
        text: "For account safety, you can only request a pairing code for your own WhatsApp number."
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
        text: "Unable to create a session for this number."
      }, { quoted: msg }).catch(() => {});
      return;
    }

    if (manager.hasSavedCreds?.(sessionId)) {
      await sock.sendMessage(chatJid, {
        text: "This number already has a saved session."
      }, { quoted: msg }).catch(() => {});
      return;
    }

    try {
      const stats = manager.getStats?.() || {};
      const maxSessions = Number(manager.maxSessions || 0);

      if (maxSessions && Number(stats.activeSessions || 0) >= maxSessions) {
        throw new Error("The bot has reached its configured session capacity.");
      }

      const code = await manager.requestPairingCode(
        sessionId,
        phone,
        handlers
      );

      await sock.sendMessage(senderJid, {
        text: [
          "SHAHZAD MD — PAIRING CODE",
          "",
          `Number: +${phone}`,
          "",
          "Your pairing code:",
          "```text",
          code,
          "```",
          "",
          "Open WhatsApp → Linked Devices → Link a Device.",
          "Enter this code on your own phone.",
          "Do not share this code with anyone."
        ].join("\n")
      });

      if (chatJid.endsWith("@g.us")) {
        await sock.sendMessage(chatJid, {
          text: "Your pairing code has been sent to your private chat."
        }, { quoted: msg }).catch(() => {});
      }
    } catch (error) {
      console.error("[PAIR ERROR]", error?.stack || error);

      await sock.sendMessage(senderJid, {
        text: `Pairing failed: ${error?.message || "Unknown error"}`
      }).catch(() => {});
    }
  }
};
