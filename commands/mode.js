const modeStore = (() => {
  try {
    return require("../lib/modeStore");
  } catch {
    return null;
  }
})();

const permissions = (() => {
  try {
    return require("../lib/permissions");
  } catch {
    return null;
  }
})();

function normalizeDigits(jid = "") {
  return String(jid || "")
    .split("@")[0]
    .split(":")[0]
    .replace(/\D+/g, "");
}

function fallbackIsOwner(senderJid, config, sock) {
  const senderDigits = normalizeDigits(senderJid);
  if (!senderDigits) return false;

  const selfCandidates = [sock?.user?.id, sock?.user?.lid]
    .map(normalizeDigits)
    .filter(Boolean);
  if (selfCandidates.includes(senderDigits)) return true;

  const rawOwners = [
    config?.ownerNumber,
    config?.owner,
    process.env.OWNER_NUMBER,
    process.env.OWNER_NUMBERS,
    process.env.BOT_OWNER
  ]
    .filter(Boolean)
    .join(",");

  const owners = rawOwners
    .split(/[,\s]+/)
    .map((v) => v.replace(/\D+/g, ""))
    .filter(Boolean);

  return owners.includes(senderDigits);
}

module.exports = {
  name: "mode",
  aliases: ["botmode", "public", "private"],
  category: "owner",
  ownerOnly: true,
  usage: ".mode <public|private>",
  description: "Switch SHAHZAD MD between public and private mode",

  async execute(sock, msg, ctx = {}) {
    const jid = ctx?.jid || msg?.key?.remoteJid;
    if (!jid) return;

    const senderJid = ctx?.senderJid || ctx?.sender || msg?.key?.participant || jid;
    const isFromMe = Boolean(msg?.key?.fromMe);
    const checkOwner =
      typeof permissions?.isOwner === "function"
        ? permissions.isOwner(senderJid, ctx?.config, sock)
        : fallbackIsOwner(senderJid, ctx?.config, sock);

    if (!isFromMe && !checkOwner) {
      return;
    }

    const invoked = String(ctx?.commandName || "mode").toLowerCase();
    const rawArg = String(ctx?.args?.[0] || "").trim().toLowerCase();
    const next =
      rawArg || (invoked === "public" || invoked === "private" ? invoked : "");

    const current =
      typeof modeStore?.getMode === "function" ? modeStore.getMode() : "public";

    if (!["public", "private"].includes(next)) {
      await sock.sendMessage(
        jid,
        {
          text: `*SHAHZAD MD Mode*\nCurrent: *${String(current).toUpperCase()}*\nUse: \`.mode public\` or \`.mode private\``
        },
        { quoted: msg }
      );
      return;
    }

    const saved =
      typeof modeStore?.setMode === "function"
        ? modeStore.setMode(next, senderJid)
        : next;

    if (ctx?.runtime) ctx.runtime.mode = saved;

    await sock.sendMessage(
      jid,
      {
        text:
          saved === "private"
            ? "Bot is now in *PRIVATE* mode."
            : "Bot is now in *PUBLIC* mode."
      },
      { quoted: msg }
    );
  }
};
