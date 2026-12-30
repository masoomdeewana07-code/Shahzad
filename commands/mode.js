const modeStore = require("../lib/modeStore");
const permissions = require("../lib/permissions");

module.exports = {
  name: "mode",
  aliases: ["botmode", "public", "private"],
  category: "owner",
  ownerOnly: true,
  usage: ".mode <public|private>",
  description: "Switch this WhatsApp session between public and private mode",

  async execute(sock, msg, ctx = {}) {
    const jid = ctx.jid || msg?.key?.remoteJid;
    if (!jid) return;

    const senderJid =
      ctx.senderJid ||
      ctx.sender ||
      msg?.key?.participant ||
      (msg?.key?.fromMe ? sock?.user?.id : "");

    const isSessionOwner =
      Boolean(msg?.key?.fromMe) ||
      permissions.isOwner(senderJid, sock);

    if (!isSessionOwner) {
      await sock.sendMessage(
        jid,
        {
          text: "Only the owner of this connected WhatsApp account can change its mode."
        },
        { quoted: msg }
      ).catch(() => {});
      return;
    }

    const sessionId = ctx.sessionId || "default";
    const invoked = String(ctx.commandName || "mode").toLowerCase();

    const args = Array.isArray(ctx.args)
      ? ctx.args
      : String(ctx.argsText || "").trim().split(/\s+/);

    const arg = String(args[0] || "").trim().toLowerCase();

    const next =
      arg ||
      (["public", "private"].includes(invoked) ? invoked : "");

    const current = modeStore.getMode(sessionId);

    if (!["public", "private"].includes(next)) {
      await sock.sendMessage(
        jid,
        {
          text:
            "*SHAHZAD MD MODE*\n" +
            `Current Mode: *${current.toUpperCase()}*\n\n` +
            "Use:\n" +
            ".mode public\n" +
            ".mode private"
        },
        { quoted: msg }
      );
      return;
    }

    try {
      const saved = modeStore.setMode(
        next,
        senderJid,
        sessionId
      );

      if (ctx.runtime) {
        ctx.runtime.mode = saved;
      }

      await sock.sendMessage(
        jid,
        {
          text: saved === "private"
            ? "This WhatsApp account is now in PRIVATE MODE. Only this account owner can use bot commands."
            : "This WhatsApp account is now in PUBLIC MODE. Everyone can use bot commands."
        },
        { quoted: msg }
      );
    } catch (error) {
      console.error("[MODE SAVE ERROR]", error);

      await sock.sendMessage(
        jid,
        {
          text: "Unable to save this account's mode. Please try again."
        },
        { quoted: msg }
      );
    }
  }
};
