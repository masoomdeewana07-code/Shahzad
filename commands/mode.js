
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

    let isOwner = false;

    try {
      if (typeof permissions.isOwner === "function") {
        isOwner = await permissions.isOwner(
          senderJid,
          ctx.config,
          sock
        );
      } else {
        isOwner = fallbackIsOwner(
          senderJid,
          ctx.config,
          sock
        );
      }
    } catch (error) {
      console.error("[MODE OWNER CHECK ERROR]", error);
    }

    if (!isOwner) return;

    const invoked = String(
      ctx.commandName || "mode"
    ).toLowerCase();

    const args = Array.isArray(ctx.args)
      ? ctx.args
      : String(ctx.argsText || "").trim().split(/\s+/);

    const arg = String(args[0] || "")
      .trim()
      .toLowerCase();

    const next =
      arg ||
      (["public", "private"].includes(invoked)
        ? invoked
        : "");

    const current = modeStore.getMode();

    if (!["public", "private"].includes(next)) {
      await sock.sendMessage(
        jid,
        {
          text:
            "*SHAHZAD MD MODE*\n" +
            `Current Mode: *${String(current).toUpperCase()}*\n\n` +
            "Use:\n" +
            ".mode public\n" +
            ".mode private"
        },
        { quoted: msg }
      );
      return;
    }

    try {
      const saved = await modeStore.setMode(next, senderJid);

      if (ctx.runtime) {
        ctx.runtime.mode = saved;
      }

      await sock.sendMessage(
        jid,
        {
          text: saved === "private"
            ? "SHAHZAD MD is now in PRIVATE MODE. Only the owner can use bot commands."
            : "SHAHZAD MD is now in PUBLIC MODE. Everyone can use bot commands."
        },
        { quoted: msg }
      );
    } catch (error) {
      console.error("[MODE SAVE ERROR]", error);

      await sock.sendMessage(
        jid,
        { text: "Unable to save bot mode. Please try again." },
        { quoted: msg }
      );
    }
  }
};
