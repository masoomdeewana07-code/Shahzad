const modeStore = require("../lib/modeStore");
const { isOwner } = require("../lib/permissions");

module.exports = {
  name: "mode",
  aliases: ["botmode"],
  category: "owner",
  ownerOnly: true,
  usage: ".mode <public|private>",
  description: "Switch SHAHZAD MD between public and private mode",

  async execute(sock, msg, ctx) {
    const jid = ctx?.jid || msg?.key?.remoteJid;
    const senderJid = ctx?.senderJid || msg?.key?.participant || jid;
    const isFromMe = Boolean(msg?.key?.fromMe);

    if (!isFromMe && !isOwner(senderJid, ctx?.config, sock)) {
      return;
    }

    const next = String(ctx?.args?.[0] || "").trim().toLowerCase();
    const current = typeof modeStore.getMode === "function" ? modeStore.getMode() : "public";

    if (!["public", "private"].includes(next)) {
      await sock.sendMessage(
        jid,
        { text: `*SHAHZAD MD Mode*\nCurrent: *${current.toUpperCase()}*\nUse: \`.mode public\` or \`.mode private\`` },
        { quoted: msg }
      );
      return;
    }

    const saved = typeof modeStore.setMode === "function" ? modeStore.setMode(next, senderJid) : next;
    if (ctx?.runtime) ctx.runtime.mode = saved;

    await sock.sendMessage(
      jid,
      { text: saved === "private" ? "Bot is now in *PRIVATE* mode." : "Bot is now in *PUBLIC* mode." },
      { quoted: msg }
    );
  }
};
