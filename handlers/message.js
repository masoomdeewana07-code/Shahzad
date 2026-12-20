const { readMode } = require("../lib/modeStore");
const { readDB, writeDB } = require("../lib/db");
const { extractText, getSenderJid } = require("../lib/text");
const { isOwner } = require("../lib/auth");
const { detectMedia, downloadTarget } = require("../lib/media");

function getReactSettings(sessionId = "default") {
  const db = readDB("settings", { react: {} });
  const entry = db.react?.[sessionId];
  if (typeof entry === "boolean") {
    return { enabled: entry, emoji: "⚡" };
  }
  return {
    enabled: entry?.enabled ?? true,
    emoji: entry?.emoji || "⚡"
  };
}

function setReactSettings(sessionId, patch) {
  const db = readDB("settings", { react: {} });
  const current = getReactSettings(sessionId);
  db.react[sessionId] = { ...current, ...patch };
  writeDB("settings", db);
  return db.react[sessionId];
}

async function handleMessage(sock, msg, commands, runtime, config) {
  if (!msg || !msg.message || msg.key?.fromMe) return;

  const jid = msg.key.remoteJid;
  if (!jid || jid === "status@broadcast") return;

  const senderJid = getSenderJid(msg, sock);
  const owner = isOwner(senderJid, config, sock);

  // ہر میسج پر تازہ موڈ پڑھیں تاکہ .mode تبدیل ہوتے ہی فوراً اثر کرے
  const currentMode = readMode(runtime?.mode || config.mode || "public");
  if (runtime) runtime.mode = currentMode;

  // پرائیویٹ موڈ میں صرف مالک کی بات مانیں؛ کسی اور کو ریپلائی یا ری ایکٹ نہ دیں
  if (currentMode === "private" && !owner) {
    return;
  }

  const sessionId = runtime?.sessionId || "default";
  const prefix = runtime?.prefix || config.prefix || ".";
  const text = extractText(msg).trim();

  const reactCfg = getReactSettings(sessionId);
  const isCommand = text.startsWith(prefix);

  if (isCommand && reactCfg.enabled) {
    try {
      await sock.sendMessage(jid, {
        react: { text: reactCfg.emoji, key: msg.key }
      });
    } catch (_) {}
  }

  if (!isCommand) return;

  const withoutPrefix = text.slice(prefix.length).trim();
  const [rawName, ...args] = withoutPrefix.split(/\s+/);
  const cmdName = (rawName || "").toLowerCase();
  if (!cmdName) return;

  const command = commands.get(cmdName);
  if (!command) return;

  if (command.ownerOnly && !owner) {
    return;
  }

  const media = detectMedia(msg);
  const ctx = {
    jid,
    senderJid,
    isOwner: owner,
    prefix,
    mode: currentMode,
    sessionId,
    text,
    args,
    media,
    downloadMedia: () => downloadTarget(sock, msg, media, config),
    getReactSettings: () => getReactSettings(sessionId),
    setReactSettings: (patch) => setReactSettings(sessionId, patch),
    config
  };

  await command.execute(sock, msg, ctx);
}

module.exports = {
  handleMessage,
  getReactSettings,
  setReactSettings
};
