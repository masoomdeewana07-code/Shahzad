module.exports = {
  name: "ping",
  aliases: ["p"],
  category: "tools",

  async execute({
    sock,
    msg,
    chatJid
  }) {
    const start = Date.now();

    await sock.sendMessage(
      chatJid || msg.key.remoteJid,
      {
        text: "🏓 SHAHZAD MD is Online!"
      },
      { quoted: msg }
    );

    const speed = Date.now() - start;

    return speed;
  }
};
