const { writeMode } = require("../lib/modeStore");

function normalizeDigits(jid = "") {
  return String(jid).split("@")[0].split(":")[0].replace(/\D/g, "");
}

function isOwnerSender(msg, config) {
  const senderJid = msg.key?.participant || msg.key?.remoteJid || "";
  if (msg.key?.fromMe) return true;

  const senderNum = normalizeDigits(senderJid);
  const ownerNums = []
    .concat(config.ownerNumber || [], config.ownerNumbers || [])
    .map((n) => String(n || "").replace(/\D/g, ""))
    .filter(Boolean);

  return Boolean(senderNum && ownerNums.includes(senderNum));
}

module.exports = {
  name: "mode",
  aliases: ["موڈ"],
  async execute({ sock, msg, args, config, runtime, rawText = "" }) {
    if (!isOwnerSender(msg, config)) {
      return;
    }

    const joined = `${args.join(" ")} ${rawText}`.toLowerCase();
    let nextMode = null;

    if (joined.includes("private") || joined.includes("پرائیویٹ") || joined.includes("پرائیوٹ")) {
      nextMode = "private";
    } else if (joined.includes("public") || joined.includes("پبلک")) {
      nextMode = "public";
    }

    if (!nextMode) {
      await sock.sendMessage(
        msg.key.remoteJid,
        { text: `موجودہ موڈ: *${runtime.mode}*\nاستعمال: .mode public / .mode private` },
        { quoted: msg }
      );
      return;
    }

    runtime.mode = writeMode(nextMode);
    await sock.sendMessage(
      msg.key.remoteJid,
      { text: `موڈ تبدیل ہو گیا: *${runtime.mode}*` },
      { quoted: msg }
    );
  },
};
