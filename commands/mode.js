const { writeMode } = require("../lib/modeStore");

function digitsOnly(jid = "") {
  return String(jid)
    .split("@")[0]
    .split(":")[0]
    .replace(/\D/g, "");
}

function isOwner(msg, config = {}) {
  const sender = digitsOnly(
    msg.key?.participant ||
    msg.key?.remoteJid ||
    ""
  );

  return (config.ownerNumbers || []).some(
    number => digitsOnly(number) === sender
  );
}

module.exports = {
  name: "mode",
  aliases: ["md"],
  category: "owner",

  async execute({
    sock,
    msg,
    args = [],
    config = {},
    runtime
  }) {
    if (!isOwner(msg, config)) {
      return sock.sendMessage(
        msg.key.remoteJid,
        { text: "Only bot owner can change mode." },
        { quoted: msg }
      );
    }

    const mode = String(args[0] || "").toLowerCase();

    if (!["public", "private"].includes(mode)) {
      return sock.sendMessage(
        msg.key.remoteJid,
        {
          text: `Current mode: ${runtime.mode}\nUse:\n.mode public\n.mode private`
        },
        { quoted: msg }
      );
    }

    runtime.mode = writeMode(mode);

    await sock.sendMessage(
      msg.key.remoteJid,
      {
        text: `SHAHZAD MD is now ${mode.toUpperCase()}.`
      },
      { quoted: msg }
    );
  }
};
