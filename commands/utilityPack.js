const config = require("../config");

function formatUptime(sec) {
  const s = Math.floor(sec);
  const d = Math.floor(s / 86400);
  const h = Math.floor((s % 86400) / 3600);
  const m = Math.floor((s % 3600) / 60);
  const r = s % 60;
  return `${d}d ${h}h ${m}m ${r}s`;
}

module.exports = {
  name: "time",
  aliases: ["uptime", "encode", "decode"],
  category: "utility",
  description: "Time, uptime, and Base64 encode/decode",

  async execute(sock, msg, ctx) {
    const jid = ctx?.jid || msg?.key?.remoteJid;
    if (!jid) return;

    const cmd = String(ctx?.commandName || "time").toLowerCase();
    const text = String(ctx?.argsText || (ctx?.args || []).join(" ") || "").trim();

    if (cmd === "uptime") {
      await sock.sendMessage(jid, { text: `⏱️ *Uptime:* ${formatUptime(process.uptime())}` }, { quoted: msg });
      return;
    }

    if (cmd === "encode") {
      if (!text) {
        await sock.sendMessage(jid, { text: "استعمال: `.encode اپنا ٹیکسٹ`" }, { quoted: msg });
        return;
      }
      await sock.sendMessage(jid, { text: Buffer.from(text, "utf8").toString("base64") }, { quoted: msg });
      return;
    }

    if (cmd === "decode") {
      if (!text) {
        await sock.sendMessage(jid, { text: "استعمال: `.decode base64_text`" }, { quoted: msg });
        return;
      }
      try {
        const out = Buffer.from(text, "base64").toString("utf8");
        await sock.sendMessage(jid, { text: out }, { quoted: msg });
      } catch {
        await sock.sendMessage(jid, { text: "غلط Base64 ٹیکسٹ ہے۔" }, { quoted: msg });
      }
      return;
    }

    const tz = config.timezone || process.env.TIMEZONE || "Asia/Karachi";
    const now = new Intl.DateTimeFormat("en-PK", {
      timeZone: tz,
      dateStyle: "medium",
      timeStyle: "medium"
    }).format(new Date());
    await sock.sendMessage(jid, { text: `🕒 *${tz}:* ${now}` }, { quoted: msg });
  }
};
