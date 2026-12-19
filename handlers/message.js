const config = require("../config");
const { readMode } = require("../lib/modeStore");

function normalizeDigits(jid = "") {
  return String(jid).split("@")[0].split(":")[0].replace(/\D/g, "");
}

function isOwner(msg) {
  const senderJid = msg.key?.participant || msg.key?.remoteJid || "";
  if (msg.key?.fromMe) return true;

  const senderNum = normalizeDigits(senderJid);
  const ownerNums = []
    .concat(config.ownerNumber || [], config.ownerNumbers || [])
    .map((n) => String(n || "").replace(/\D/g, ""))
    .filter(Boolean);

  return Boolean(senderNum && ownerNums.includes(senderNum));
}

async function handleMessage(sock, msg, commands, runtime) {
  if (!msg?.message || msg.key?.remoteJid === "status@broadcast") return;

  runtime.mode = readMode(runtime.mode || "public");

  const body = (
    msg.message.conversation ||
    msg.message.extendedTextMessage?.text ||
    msg.message.imageMessage?.caption ||
    msg.message.videoMessage?.caption ||
    ""
  ).trim();

  if (!body) return;

  // پرائیویٹ موڈ میں صرف مالک کو اجازت؛ دوسروں کو مکمل خاموش (کوئی ریپلائی نہیں)
  if (runtime.mode === "private" && !isOwner(msg)) {
    return;
  }

  const prefix = runtime.prefix || config.prefix || ".";
  const normalizedBody = body.replace(/\s+/g, " ");

  // براہ راست اردو موڈ ٹرگرز
  if (
    normalizedBody === "موڈ پرائیویٹ" ||
    normalizedBody === "موڈ پرائیوٹ" ||
    normalizedBody === "موڈ پبلک"
  ) {
    const modeCmd = commands.get("mode");
    if (modeCmd) {
      const target = normalizedBody.includes("پبلک") ? ["public"] : ["private"];
      await modeCmd.execute({ sock, msg, args: target, config, runtime, rawText: normalizedBody });
    }
    return;
  }

  if (!body.startsWith(prefix)) return;

  const withoutPrefix = body.slice(prefix.length).trim();
  const [cmdName, ...args] = withoutPrefix.split(/\s+/);
  if (!cmdName) return;

  const command =
    commands.get(cmdName.toLowerCase()) ||
    [...commands.values()].find((c) => Array.isArray(c.aliases) && c.aliases.includes(cmdName.toLowerCase()));

  if (!command) return;

  await command.execute({ sock, msg, args, config, runtime, rawText: body });
}

module.exports = { handleMessage };
