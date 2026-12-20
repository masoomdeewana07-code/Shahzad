const { writeMode } = require("../lib/modeStore");

function digitsOnly(jid = "") {
  return String(jid).split("@")[0].split(":")[0].replace(/\D/g, "");
}

function isOwnerMessage(msg, config = {}) {
  const sender = digitsOnly(msg.key?.participant || msg.key?.remoteJid || "");
  const owners = []
    .concat(config.ownerNumbers || [], config.ownerNumber || [], (process.env.OWNER_NUMBERS || "").split(","))
    .map((n) => String(n || "").replace(/\D/g, ""))
    .filter(Boolean);
  return Boolean(sender && owners.includes(sender));
}

module.exports = {
  name: "mode",
  aliases: ["موڈ"],
  category: "owner",
  async execute({ sock, msg, args = [], config = {}, runtime, rawText = "" }) {
    if (!isOwnerMessage(msg, config)) return;

    const text = `${args.join(" ")} ${rawText}`.toLowerCase();
    let nextMode = null;
    if (text.includes("private") || text.includes("پرائیویٹ") || text.includes("پرائیوٹ")) {
      nextMode = "private";
    } else if (text.includes("public") || text.includes("پبلک")) {
      nextMode = "public";
    }

    if (!nextMode) {
      await sock.sendMessage(
        msg.key.remoteJid,
        { text: `Current mode: *${runtime.mode}*\nUse: .mode public | .mode private` },
        { quoted: msg }
      );
      return;
    }

    runtime.mode = writeMode(nextMode);
    await sock.sendMessage(
      msg.key.remoteJid,
      { text: `SHAHZAD MD mode updated to *${runtime.mode.toUpperCase()}*.` },
      { quoted: msg }
    );
  },
};
