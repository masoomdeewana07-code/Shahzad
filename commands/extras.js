
module.exports = {
  name: "ping",
  aliases: ["alive", "quote", "info"],
  category: "utility",
  description: "Bot speed, uptime, system info and daily quotes",

  async execute(sock, msg, ctx = {}) {
    const jid = ctx?.jid || msg?.key?.remoteJid;
    if (!jid) return;

    const cmd = String(ctx?.commandName || "ping")
      .toLowerCase()
      .replace(/^\./, "");

    const startedAt = Date.now();

    const formatUptime = (seconds) => {
      const days = Math.floor(seconds / 86400);
      const hours = Math.floor((seconds % 86400) / 3600);
      const minutes = Math.floor((seconds % 3600) / 60);
      const secs = Math.floor(seconds % 60);

      return [
        days ? `${days}d` : "",
        hours ? `${hours}h` : "",
        minutes ? `${minutes}m` : "",
        `${secs}s`
      ].filter(Boolean).join(" ");
    };

    const quotes = [
      "Work silently. Let your success make the noise.",
      "Every difficult road leads to a new opportunity.",
      "Consistency is the key to success.",
      "Never stop learning. Never stop improving.",
      "Small steps every day create big results."
    ];

    try {
      if (cmd === "quote") {
        const quote = quotes[
          Math.floor(Math.random() * quotes.length)
        ];

        await sock.sendMessage(
          jid,
          { text: `💬 *DAILY QUOTE*\n\n${quote}\n\n— SHAHZAD MD` },
          { quoted: msg }
        );
        return;
      }

      if (cmd === "info") {
        const memory = process.memoryUsage();
        const uptime = formatUptime(process.uptime());

        const text =
          "╭━━〔 🤖 SHAHZAD MD INFO 〕━━╮\n\n" +
          "🟢 Status: Online\n" +
          `⏱️ Uptime: ${uptime}\n` +
          `🧠 RAM: ${Math.round(memory.rss / 1024 / 1024)} MB\n` +
          `📦 Heap: ${Math.round(memory.heapUsed / 1024 / 1024)} MB\n` +
          `🟢 Node.js: ${process.version}\n` +
          `🖥️ Platform: ${process.platform}\n\n` +
          "╰━━━━━━━━━━━━━━━━━━━━╯";

        await sock.sendMessage(
          jid,
          { text },
          { quoted: msg }
        );
        return;
      }

      if (cmd === "alive") {
        const uptime = formatUptime(process.uptime());

        await sock.sendMessage(
          jid,
          {
            text:
              "╭━━〔 🟢 SHAHZAD MD ALIVE 〕━━╮\n\n" +
              "✅ Bot is online and responding.\n" +
              `⏱️ Uptime: ${uptime}\n` +
              `📅 Time: ${new Date().toLocaleString("en-PK", { timeZone: "Asia/Karachi" })}\n\n` +
              "╰━━━━━━━━━━━━━━━━━━━━╯"
          },
          { quoted: msg }
        );
        return;
      }

      // Ping: measure the time taken to send the WhatsApp reply.
      await sock.sendMessage(
        jid,
        { text: "⚡ Checking SHAHZAD MD..." },
        { quoted: msg }
      );

      const latency = Date.now() - startedAt;

      await sock.sendMessage(
        jid,
        {
          text:
            "╭━━〔 ⚡ SHAHZAD MD PING 〕━━╮\n\n" +
            `⚡ Response Time: ${latency} ms\n` +
            "🟢 Status: Online\n\n" +
            "╰━━━━━━━━━━━━━━━━━━━━╯"
        },
        { quoted: msg }
      );

    } catch (error) {
      console.error("[PING COMMAND ERROR]", error);

      try {
        await sock.sendMessage(
          jid,
          { text: "❌ Unable to complete this command. Please try again." },
          { quoted: msg }
        );
      } catch {}
    }
  }
};
