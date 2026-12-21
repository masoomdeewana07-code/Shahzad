const modeStore = require("../lib/modeStore");
const permissions = require("../lib/permissions");

function normalizeDigits(jid = "") {
  return String(jid || "")
    .split("@")[0]
    .split(":")[0]
    .replace(/\D+/g, "");
}

function fallbackIsOwner(senderJid, config, sock) {
  const sender = normalizeDigits(senderJid);
  if (!sender) return false;

  const self = [
    sock?.user?.id,
    sock?.user?.lid
  ].map(normalizeDigits).filter(Boolean);

  if (self.includes(sender)) return true;

  const raw = [
    config?.ownerNumber,
    config?.ownerNumbers,
    config?.owner,
    process.env.OWNER_NUMBER,
    process.env.OWNER_NUMBERS,
    process.env.BOT_OWNER
  ].filter(Boolean).join(",");

  const owners = raw
    .split(/[,\s]+/)
    .map(normalizeDigits)
    .filter(Boolean);

  return owners.includes(sender);
}

module.exports = {
  name: "mode",
  aliases: ["botmode", "public", "private"],
  category: "owner",
  ownerOnly: true,
  usage: ".mode <public|private>",
  description: "Switch SHAHZAD MD public/private mode",

  async execute(sock, msg, ctx = {}) {
    const jid = ctx.jid || msg?.key?.remoteJid;
    if (!jid) return;

    const senderJid =
      ctx.senderJid ||
      ctx.sender ||
      msg?.key?.participant ||
      (msg?.key?.fromMe ? sock?.user?.id : "");

    const isOwner =
      typeof permissions.isOwner === "function"
        ? permissions.isOwner(senderJid, ctx.config, sock)
        : fallbackIsOwner(senderJid, ctx.config, sock);

    if (!isOwner) return;

    const invoked = String(ctx.commandName || "mode").toLowerCase();
    const arg = String(ctx.args?.[0] || "").trim().toLowerCase();

    const next =
      arg || (invoked === "public" || invoked === "private" ? invoked : "");

    const current = modeStore.getMode();

    if (!["public", "private"].includes(next)) {
      await sock.sendMessage(jid, {
        text:
          `*SHAHZAD MD MODE*\n` +
          `Current Mode: *${String(current).toUpperCase()}*\n\n` +
          `Use:\n.mode public\n.mode private`
      }, { quoted: msg });
      return;
    }

    const saved = modeStore.setMode(next, senderJid);

    if (ctx.runtime) {
      ctx.runtime.mode = saved;
    }

    await sock.sendMessage(jid, {
      text: saved === "private"
        ? "🔒 SHAHZAD MD is now in *PRIVATE MODE*."
        : "🌍 SHAHZAD MD is now in *PUBLIC MODE*."
    }, { quoted: msg });
  }
};
