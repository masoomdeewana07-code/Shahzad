const config = require("../../config");

module.exports = {
  name: "menu",
  aliases: ["help"],
  category: "owner",
  async execute({ sock, msg, chatJid, commands }) {
    const names = [...new Set([...commands.values()].map((c) => `${config.prefix}${c.name}`))];
    const text = [
      `*${config.botName} Menu*`,
      `Prefix: ${config.prefix}`,
      "",
      ...names.map((n) => `• ${n}`),
    ].join("\n");

    await sock.sendMessage(chatJid, { text }, { quoted: msg });
  },
};
