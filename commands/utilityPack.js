
const config = require("../config");

function formatUptime(sec) {
  const s = Math.floor(sec);
  const d = Math.floor(s / 86400);
  const h = Math.floor((s % 86400) / 3600);
  const m = Math.floor((s % 3600) / 60);
  const r = s % 60;

  return `${d}d ${h}h ${m}m ${r}s`;
}

function isValidBase64(value) {
  if (!value || value.length % 4 !== 0) return false;

  return /^(?:[A-Za-z0-9+/]{4})*(?:[A-Za-z0-9+/]{2}==|[A-Za-z0-9+/]{3}=)?$/.test(value);
}

module.exports = {
  name: "time",
  aliases: ["uptime", "encode", "decode"],
  category: "utility",

  description: "Time, uptime, and Base64 encode/decode",

  async execute(sock, msg, ctx = {}) {
    const jid = ctx?.jid || msg?.key?.remoteJid;
    if (!jid) return;

    const cmd = String(
      ctx?.commandName || "time"
    ).toLowerCase();

    const text = String(
      ctx?.argsText ||
      (Array.isArray(ctx?.args) ? ctx.args.join(" ") : "")
    ).trim();

    const send = async message => {
      return sock.sendMessage(
        jid,
        { text: message },
        { quoted: msg }
      );
    };

    try {
      // UPTIME
      if (cmd === "uptime") {
        return send(
          `⏱️ *SHAHZAD MD UPTIME*\n\n${formatUptime(process.uptime())}`
        );
      }

      // BASE64 ENCODE
      if (cmd === "encode") {
        if (!text) {
          return send("Usage: `.encode your text`");
        }

        if (text.length > 10000) {
          return send("❌ Text is too long.");
        }

        const encoded = Buffer
          .from(text, "utf8")
          .toString("base64");

        return send(
          `🔐 *BASE64 ENCODED*\n\n${encoded}`
        );
      }

      // BASE64 DECODE
      if (cmd === "decode") {
        if (!text) {
          return send("Usage: `.decode base64_text`");
        }

        if (text.length > 15000 || !isValidBase64(text)) {
          return send("❌ Invalid Base64 text.");
        }

        const decoded = Buffer
          .from(text, "base64")
          .toString("utf8");

        return send(
          `🔓 *BASE64 DECODED*\n\n${decoded || "(Empty result)"}`
        );
      }

      // TIME
      const tz =
        config?.timezone ||
        process.env.TIMEZONE ||
        "Asia/Karachi";

      const now = new Intl.DateTimeFormat("en-PK", {
        timeZone: tz,
        dateStyle: "full",
        timeStyle: "medium"
      }).format(new Date());

      return send(
        `🕒 *SHAHZAD MD TIME*\n\n` +
        `🌍 Timezone: ${tz}\n` +
        `📅 ${now}`
      );

    } catch (error) {
      console.error("[TIME COMMAND ERROR]", error);

      return send(
        "❌ Unable to process this command. Check your timezone configuration."
      );
    }
  }
};
