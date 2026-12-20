const config = require("../../config");

module.exports = {
  name: "menu",
  aliases: ["help"],
  category: "owner",

  async execute({
    sock,
    msg,
    chatJid,
    commands
  }) {
    const target =
      chatJid || msg.key.remoteJid;

    const names = [
      ...new Set(
        [...commands.values()].map(command =>
          `${config.prefix}${command.name}`
        )
      )
    ];

    const text = [
      `*${config.botName} MENU*`,
      `Owner: ${config.ownerName}`,
      `Prefix: ${config.prefix}`,
      `Commands: ${names.length}`,
      "",
      ...names.map(name => `• ${name}`)
    ].join("\n");

    await sock.sendMessage(
      target,
      { text },
      { quoted: msg }
    );
  }
};
