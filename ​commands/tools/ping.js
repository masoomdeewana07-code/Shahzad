module.exports = {
  name: "ping",
  aliases: ["p"],
  category: "tools",
  async execute({ sock, msg, chatJid }) {
    const start = Date.now();
    await sock.sendMessage(chatJid, { text: `Pong! Speed: ${Date.now() - start}ms` }, { quoted: msg });
  },
};
