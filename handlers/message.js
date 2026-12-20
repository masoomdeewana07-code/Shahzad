const { readMode } = require("../lib/modeStore");
const { readDB, writeDB } = require("../lib/database");
const { extractText, getSenderJid } = require("../lib/text");
const { isOwner } = require("../lib/permissions");
const { detectMedia, downloadTarget } = require("../lib/media");

// کمانڈ کے نام کے حساب سے ڈیفالٹ ایموجیز
const DEFAULT_COMMAND_EMOJIS = {
  // مینیو اور اسٹیٹس
  menu: "📜",
  help: "📜",
  list: "📜",
  ping: "🏓",
  speed: "⚡",
  status: "📊",
  alive: "✅",

  // اسٹیکرز اور میڈیا
  sticker: "🎨",
  s: "🎨",
  ssticker: "🔊",
  soundsticker: "🔊",
  ss: "🔊",
  tomp3: "🎧",
  mp3: "🎧",
  audio: "🎵",
  video: "🎬",
  photo: "🖼️",
  img: "🖼️",

  // سوشل میڈیا / سرچ
  yts: "🔎",
  ytsearch: "🔎",
  searchyt: "🔎",
  play: "🎵",
  song: "🎵",
  yt: "▶️",
  tiktok: "🎵",
  tt: "🎵",
  ig: "📸",
  insta: "📸",
  fb: "📘",
  tts: "🗣️",

  // اونر اور سیٹنگز
  mode: "⚙️",
  public: "🌍",
  private: "🔒",
  react: "😎",
  autoreact: "😎",
  rx: "😎"
};

function getReactSettings(sessionId = "default") {
  const db = readDB("settings", { react: {} });
  const entry = db.react?.[sessionId];

  if (typeof entry === "boolean") {
    return {
      enabled: entry,
      mode: "auto",
      emoji: "⚡",
      customMap: {}
    };
  }

  return {
    enabled: entry?.enabled ?? true,
    mode: entry?.mode || "auto", // "auto" یا "fixed"
    emoji: entry?.emoji || "⚡",
    customMap: entry?.customMap || {}
  };
}

function setReactSettings(sessionId, patch) {
  const db = readDB("settings", { react: {} });
  const current = getReactSettings(sessionId);
  db.react[sessionId] = {
    ...current,
    ...patch,
    customMap: patch.customMap ?? current.customMap
  };
  writeDB("settings", db);
  return db.react[sessionId];
}

function pickCommandEmoji(cmdName, command, reactCfg) {
  if (reactCfg.mode === "fixed") {
    return reactCfg.emoji || "⚡";
  }

  // 1. اگر اونر نے اس کمانڈ کے لیے اپنا ایموجی سیٹ کیا ہو
  if (reactCfg.customMap && reactCfg.customMap[cmdName]) {
    return reactCfg.customMap[cmdName];
  }

  // 2. کمانڈ کے نام سے میچ کریں
  if (DEFAULT_COMMAND_EMOJIS[cmdName]) {
    return DEFAULT_COMMAND_EMOJIS[cmdName];
  }

  // 3. کمانڈ کی کیٹیگری کے حساب سے فال بیک ایموجی
  const category = (command?.category || "").toLowerCase();
  if (category === "sticker") return "🎨";
  if (category === "media") return "🎬";
  if (category === "social") return "🔎";
  if (category === "owner") return "👑";
  if (category === "group") return "👥";

  // 4. آخری ڈیفالٹ ایموجی
  return reactCfg.emoji || "⚡";
}

async function handleMessage(sock, msg, commands, runtime, config) {
  if (!msg || !msg.message || msg.key?.fromMe) return;

  const jid = msg.key.remoteJid;
  if (!jid || jid === "status@broadcast") return;

  const senderJid = getSenderJid(msg, sock);
  const owner = isOwner(senderJid, config, sock);

  // ہر میسج پر تازہ موڈ پڑھیں
  const currentMode = readMode(runtime?.mode || config.mode || "public");
  if (runtime) runtime.mode = currentMode;

  // پرائیویٹ موڈ میں صرف مالک کی بات مانیں؛ کسی اور کو ریپلائی یا ری ایکٹ نہ دیں
  if (currentMode === "private" && !owner) {
    return;
  }

  const sessionId = runtime?.sessionId || "default";
  const prefix = runtime?.prefix || config.prefix || ".";
  const text = extractText(msg).trim();

  if (!text.startsWith(prefix)) return;

  const withoutPrefix = text.slice(prefix.length).trim();
  const [rawName, ...args] = withoutPrefix.split(/\s+/);
  const cmdName = (rawName || "").toLowerCase();
  if (!cmdName) return;

  const command = commands.get(cmdName);
  if (!command) return;

  if (command.ownerOnly && !owner) {
    return;
  }

  const reactCfg = getReactSettings(sessionId);
  if (reactCfg.enabled) {
    const chosenEmoji = pickCommandEmoji(cmdName, command, reactCfg);
    try {
      await sock.sendMessage(jid, {
        react: { text: chosenEmoji, key: msg.key }
      });
    } catch (_) {}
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
  setReactSettings,
  DEFAULT_COMMAND_EMOJIS
};
