const { readMode } = require("../lib/modeStore");

function digitsOnly(jid = "") {
  return String(jid).split("@")[0].split(":")[0].replace(/\D/g, "");
}

function isOwner(msg, config = {}) {
  const sender = digitsOnly(msg.key?.participant || msg.key?.remoteJid || "");
  const owners = []
    .concat(config.ownerNumbers || [], config.ownerNumber || [], (process.env.OWNER_NUMBERS || "").split(","))
    .map((n) => String(n || "").replace(/\D/g, ""))
    .filter(Boolean);
  return Boolean(sender && owners.includes(sender));
}

function extractBody(message = {}) {
  return (
    message.conversation ||
    message.extendedTextMessage?.text ||
    message.imageMessage?.caption ||
    message.videoMessage?.caption ||
    ""
  ).trim();
}

async function handleMessage(sock, msg, commands, runtime, config = {}) {
  if (!msg?.message || msg.key?.remoteJid === "status@broadcast") return;

  runtime.mode = readMode(runtime.mode || "public");
  const body = extractBody(msg.message);
  if (!body) return;

  if (runtime.mode === "private" && !isOwner(msg, config)) {
    return;
  }

  const normalized = body.replace(/\s+/g, " ");
  if (normalized === "موڈ پرائیویٹ" || normalized === "موڈ پرائیوٹ" || normalized === "موڈ پبلک") {
    const modeCmd = commands.get("mode");
    if (modeCmd) {
      const target = normalized.includes("پبلک") ? ["public"] : ["private"];
      await modeCmd.execute({ sock, msg, args: target, config, runtime, rawText: normalized });
    }
    return;
  }

  const prefix = runtime.prefix || config.prefix || process.env.BOT_PREFIX || ".";
  if (!body.startsWith(prefix)) return;

  const parts = body.slice(prefix.length).trim().split(/\s+/);
  const cmdName = (parts.shift() || "").toLowerCase();
  if (!cmdName) return;

  const command =
    commands.get(cmdName) ||
    [...commands.values()].find((c) => Array.isArray(c.aliases) && c.aliases.includes(cmdName));

  if (!command) return;

  await command.execute({ sock, msg, args: parts, config, runtime, rawText: body });
}

module.exports = { handleMessage };
