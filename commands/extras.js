module.exports = {
  name: "ping",
  aliases: ["alive", "quote", "info"],
  category: "utility",
  description: "Quick bot health, uptime, quote, and info commands",

  async execute(sock, msg, ctx) {
    const jid = ctx?.jid || msg?.key?.remoteJid;
    const cmd = String(ctx?.commandName || "ping").toLowerCase();
    const start = Date.now();

    if (cmd === "quote") {
      const quotes = [
        "محنت خاموشی سے کریں، نتیجہ خود بولے گا۔",
        "ہر مشکل کے بعد آسانی ضرور ہے۔",
        "سادہ اور مضبوط نظام ہمیشہ دیرپا ہوتا ہے۔"
      ];
      const q = quotes[Math.floor(Math.random() * quotes.length)];
      await sock.sendMessage(jid, { text: `💬 ${q}` }, { quoted: msg });
      return;
    }

    if (cmd === "info") {
      const memMb = Math.round(process.memoryUsage().rss / 1024 / 1024);
      await sock.sendMessage(
        jid,
        { text: `🤖 *SHAHZAD MD*\n• Uptime: ${Math.floor(process.uptime())}s\n• Memory: ${memMb} MB` },
        { quoted: msg }
      );
      return;
    }

    const latency = Date.now() - start;
    await sock.sendMessage(jid, { text: `⚡ ${cmd.toUpperCase()} — ${latency}ms` }, { quoted: msg });
  }
};
