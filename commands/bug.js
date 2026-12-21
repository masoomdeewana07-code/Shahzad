
const fs = require("fs");
const path = require("path");
const crypto = require("crypto");

const REPORT_DIR = path.join(process.cwd(), "data");
const REPORT_FILE = path.join(REPORT_DIR, "bug-reports.jsonl");

const MAX_LENGTH = 1200;
const COOLDOWN_MS = 60 * 1000;
const cooldowns = new Map();

function maskNumber(jid = "") {
  const number = String(jid).split("@")[0].split(":")[0];

  if (number.length <= 5) return "Hidden";

  return number.slice(0, 3) + "****" + number.slice(-3);
}

function getChatType(jid = "") {
  if (jid.endsWith("@g.us")) return "Group";
  if (jid.endsWith("@s.whatsapp.net")) return "Private";
  return "Unknown";
}

function saveReport(report) {
  fs.mkdirSync(REPORT_DIR, { recursive: true });
  fs.appendFileSync(
    REPORT_FILE,
    JSON.stringify(report) + "\n",
    "utf8"
  );
}

module.exports = {
  name: "bug",
  aliases: ["report", "bugreport"],
  category: "support",
  description: "Submit a detailed bot bug report",

  async execute(sock, msg, ctx) {
    const jid = ctx?.jid || msg?.key?.remoteJid;
    const sender =
      ctx?.senderJid ||
      msg?.key?.participant ||
      msg?.key?.remoteJid ||
      "unknown";

    const detail = String(ctx?.argsText || "").trim();

    if (!jid) return;

    if (!detail) {
      await sock.sendMessage(
        jid,
        {
          text:
            "╭━━〔 🐞 SHAHZAD MD BUG REPORT 〕━━╮\n\n" +
            "مسئلہ رپورٹ کرنے کے لیے لکھیں:\n\n" +
            "`.bug مسئلے کی مکمل تفصیل`\n\n" +
            "مثال:\n" +
            "`.bug play کمانڈ گانا ڈاؤن لوڈ نہیں کر رہی`\n\n" +
            "آپ کمانڈ کا نام، ایرر اور مسئلے کی تفصیل بھی لکھ سکتے ہیں۔\n\n" +
            "╰━━━━━━━━━━━━━━━━━━━━╯"
        },
        { quoted: msg }
      );
      return;
    }

    if (detail.length > MAX_LENGTH) {
      await sock.sendMessage(
        jid,
        {
          text: `❌ رپورٹ زیادہ لمبی ہے۔ زیادہ سے زیادہ ${MAX_LENGTH} حروف لکھیں۔`
        },
        { quoted: msg }
      );
      return;
    }

    const now = Date.now();
    const lastReport = cooldowns.get(sender) || 0;

    if (now - lastReport < COOLDOWN_MS) {
      const seconds = Math.ceil(
        (COOLDOWN_MS - (now - lastReport)) / 1000
      );

      await sock.sendMessage(
        jid,
        {
          text: `⏳ آپ نے ابھی رپورٹ بھیجی ہے۔ دوبارہ کوشش کے لیے ${seconds} سیکنڈ انتظار کریں۔`
        },
        { quoted: msg }
      );
      return;
    }

    const reportId =
      "BUG-" + crypto.randomBytes(4).toString("hex").toUpperCase();

    const report = {
      id: reportId,
      bot: "SHAHZAD MD",
      detail,
      sender: maskNumber(sender),
      chatType: getChatType(jid),
      chat: maskNumber(jid),
      timestamp: new Date().toISOString(),
      status: "NEW"
    };

    try {
      saveReport(report);

      console.log(
        "[SHAHZAD MD BUG REPORT]",
        JSON.stringify(report)
      );

      cooldowns.set(sender, now);

      // Optional: send report to the configured bot owner.
      const ownerJid = String(
        process.env.BUG_REPORT_TO || ""
      ).trim();

      if (
        ownerJid &&
        ownerJid !== jid &&
        /^(?:\d+@s\.whatsapp\.net|[\d-]+@g\.us)$/.test(ownerJid)
      ) {
        try {
          await sock.sendMessage(ownerJid, {
            text:
              "╭━━〔 🐞 NEW BUG REPORT 〕━━╮\n\n" +
              `🆔 ID: ${reportId}\n` +
              `👤 Sender: ${report.sender}\n` +
              `💬 Chat: ${report.chatType}\n` +
              `🕒 Time: ${report.timestamp}\n\n` +
              "📝 PROBLEM:\n" +
              detail +
              "\n\n╰━━━━━━━━━━━━━━━━━━━━╯"
          });
        } catch (ownerError) {
          console.error(
            "[BUG REPORT OWNER NOTIFICATION ERROR]",
            ownerError.message
          );
        }
      }

      await sock.sendMessage(
        jid,
        {
          text:
            "╭━━〔 ✅ REPORT SUBMITTED 〕━━╮\n\n" +
            "آپ کی بگ رپورٹ کامیابی سے ریکارڈ ہوگئی ہے۔\n\n" +
            `🆔 Report ID: ${reportId}\n` +
            "🤖 Bot: SHAHZAD MD\n" +
            "📌 Status: NEW\n\n" +
            "شکریہ! آپ کی رپورٹ بوٹ کو بہتر بنانے میں مدد دے گی۔\n\n" +
            "╰━━━━━━━━━━━━━━━━━━━━╯"
        },
        { quoted: msg }
      );
    } catch (error) {
      console.error("[BUG REPORT SAVE ERROR]", error);

      await sock.sendMessage(
        jid,
        {
          text:
            "❌ رپورٹ محفوظ نہیں ہو سکی۔\n" +
            "براہ کرم کچھ دیر بعد دوبارہ کوشش کریں۔"
        },
        { quoted: msg }
      );
    }
  }
};
