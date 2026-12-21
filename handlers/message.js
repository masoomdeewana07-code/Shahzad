const baseConfig = require("../config");
const modeStore = require("../lib/modeStore");
const database = require("../lib/database");
const { isOwner } = require("../lib/permissions");
const mediaHandlers = require("./media");

let botControl = null;
try {
  botControl = require("../lib/botControl");
} catch (_) {
  botControl = null;
}

let textLib = null;
try {
  textLib = require("../lib/text");
} catch (_) {
  textLib = null;
}

let mediaLib = null;
try {
  mediaLib = require("../lib/media");
} catch (_) {
  mediaLib = null;
}

let mediaHelper = null;
try {
  mediaHelper = require("../lib/mediaHelper");
} catch (_) {
  mediaHelper = null;
}

// A-Z Command Emojis & Aliases Map
const DEFAULT_COMMAND_EMOJIS = {
  aconv: "🎧",
  admin: "👑",
  alive: "✅",
  as: "🔊",
  audio: "🎵",
  audioconvert: "🎧",
  audiosticker: "🎧",
  autoreact: "😎",
  calc: "🧮",
  coin: "🪙",
  creator: "👑",
  dice: "🎲",
  dp: "🖼️",
  fb: "📘",
  film: "🎥",
  help: "📜",
  ig: "📸",
  img: "🖼️",
  insta: "📸",
  list: "📜",
  lo: "❤️",
  love: "❤️",
  m: "📜",
  me: "🎙️",
  menu: "📜",
  mode: "⚙️",
  movie: "🎥",
  mp3: "🎧",
  myvoice: "🎙️",
  open: "🔓",
  owner: "👑",
  photo: "🖼️",
  ping: "🏓",
  play: "🎵",
  playaudio: "🎵",
  playvideo: "🎬",
  private: "🔒",
  public: "🌍",
  react: "😎",
  rvo: "🔓",
  rx: "😎",
  s: "🎨",
  searchyt: "🔎",
  simage: "🎨",
  song: "🎵",
  speaker: "🔊",
  speed: "⚡",
  ss: "🔊",
  ssticker: "🔊",
  status: "📊",
  sticker: "🎨",
  stickervideo: "🎞️",
  sv: "🎞️",
  time: "🕒",
  tiktok: "🎵",
  toaudio: "🎧",
  tomp3: "🎧",
  tt: "🎵",
  tts: "🗣️",
  video: "🎬",
  videoaudio: "🎧",
  viewonce: "🔓",
  voice: "🎙️",
  vv: "🔓",
  yt: "▶️",
  ytmp4: "🎬",
  yts: "🔎",
  ytsearch: "🔎"
};

const COMMAND_ALIAS_MAP = {
  m: "menu",
  help: "menu",
  list: "menu",
  admin: "owner",
  creator: "owner",
  lo: "love",
  voice: "me",
  myvoice: "me",
  s: "sticker",
  simage: "sticker",
  stickervideo: "sticker",
  sv: "sticker",
  soundsticker: "ssticker",
  as: "ssticker",
  ss: "ssticker",
  speaker: "ssticker",
  mp3: "tomp3",
  toaudio: "tomp3",
  audiosticker: "tomp3",
  videoaudio: "tomp3",
  aconv: "audioconvert",
  viewonce: "vv",
  rvo: "vv",
  open: "vv",
  song: "play",
  playaudio: "play",
  audio: "play",
  playvideo: "video",
  ytmp4: "video",
  film: "movie",
  ytsearch: "yts",
  searchyt: "yts",
  insta: "ig",
  tt: "tiktok",
  img: "photo",
  dp: "photo",
  botmode: "mode",
  autoreact: "react",
  rx: "react"
};

function readSettingsDb() {
  if (typeof database.readJson === "function") {
    return database.readJson("settings", { react: {} });
  }
  if (typeof database.readDB === "function") {
    return database.readDB("settings", { react: {} });
  }
  return { react: {} };
}

function writeSettingsDb(data) {
  if (typeof database.writeJson === "function") {
    return database.writeJson("settings", data);
  }
  if (typeof database.writeDB === "function") {
    return database.writeDB("settings", data);
  }
  return false;
}

function readCurrentMode(fallbackMode) {
  if (botControl && typeof botControl.ensureControlStore === "function") {
    const store = botControl.ensureControlStore();
    if (store?.mode) return store.mode;
  }
  if (typeof modeStore.getMode === "function") {
    return modeStore.getMode();
  }
  if (typeof modeStore.readMode === "function") {
    return modeStore.readMode(fallbackMode);
  }
  return fallbackMode || "public";
}

function extractMessageText(msg) {
  if (textLib && typeof textLib.extractText === "function") {
    return String(textLib.extractText(msg) || "");
  }
  const m = msg?.message || {};
  return String(
    m.conversation ||
      m.extendedTextMessage?.text ||
      m.imageMessage?.caption ||
      m.videoMessage?.caption ||
      ""
  );
}

function extractSenderJid(msg, sock) {
  if (textLib && typeof textLib.getSenderJid === "function") {
    return textLib.getSenderJid(msg, sock);
  }
  if (msg?.key?.fromMe && sock?.user?.id) {
    return sock.user.id;
  }
  const chatJid = msg?.key?.remoteJid || "";
  return chatJid.endsWith("@g.us") ? msg?.key?.participant || chatJid : chatJid;
}

function checkOwner(msg, senderJid, sock, cfg) {
  if (msg?.key?.fromMe) return true;
  try {
    return Boolean(isOwner(senderJid, sock));
  } catch (_) {
    try {
      return Boolean(isOwner(senderJid, cfg, sock));
    } catch {
      return false;
    }
  }
}

function normalizeCommandAndArgs(withoutPrefix) {
  if (/^sound\s+sticker\b/i.test(withoutPrefix)) {
    const rest = withoutPrefix.replace(/^sound\s+sticker\b/i, "").trim();
    return { cmdName: "ssticker", args: rest ? rest.split(/\s+/) : [] };
  }
  if (/^audio\s+sticker\b/i.test(withoutPrefix)) {
    const rest = withoutPrefix.replace(/^audio\s+sticker\b/i, "").trim();
    return { cmdName: "ssticker", args: rest ? rest.split(/\s+/) : [] };
  }
  if (/^play\s+video\s+song\b/i.test(withoutPrefix)) {
    const rest = withoutPrefix.replace(/^play\s+video\s+song\b/i, "").trim();
    return { cmdName: "video", args: rest ? rest.split(/\s+/) : [] };
  }
  if (/^play\s+audio\s+song\b/i.test(withoutPrefix)) {
    const rest = withoutPrefix.replace(/^play\s+audio\s+song\b/i, "").trim();
    return { cmdName: "play", args: rest ? rest.split(/\s+/) : [] };
  }

  const [rawName, ...args] = withoutPrefix.split(/\s+/);
  const rawLower = (rawName || "").toLowerCase();
  const cmdName = COMMAND_ALIAS_MAP[rawLower] || rawLower;
  return { cmdName, args };
}

function resolveCommand(commands, cmdName) {
  if (!commands || !cmdName) return null;
  const candidates = [cmdName, COMMAND_ALIAS_MAP[cmdName]].filter(Boolean);

  for (const key of candidates) {
    if (typeof commands.resolve === "function") {
      const hit = commands.resolve(key);
      if (hit) return hit;
    }
    if (commands.commands instanceof Map) {
      if (commands.commands.has(key)) return commands.commands.get(key);
      const primary = commands.aliases?.get?.(key);
      if (primary && commands.commands.has(primary)) {
        return commands.commands.get(primary);
      }
    }
    if (commands instanceof Map && commands.has(key)) {
      return commands.get(key);
    }
    if (typeof commands === "object" && commands[key]) {
      return commands[key];
    }
  }
  return null;
}

function getReactSettings(sessionId = "default") {
  const db = readSettingsDb();
  const entry = db.react?.[sessionId];

  if (typeof entry === "boolean") {
    return { enabled: entry, mode: "auto", emoji: "⚡", customMap: {} };
  }

  return {
    enabled: entry?.enabled ?? true,
    mode: entry?.mode || "auto",
    emoji: entry?.emoji || "⚡",
    customMap: entry?.customMap || {}
  };
}

function setReactSettings(sessionId, patch) {
  const db = readSettingsDb();
  const current = getReactSettings(sessionId);
  const nextReact = { ...(db.react || {}) };
  nextReact[sessionId] = {
    ...current,
    ...patch,
    customMap: patch.customMap ?? current.customMap
  };
  writeSettingsDb({ ...db, react: nextReact });
  return nextReact[sessionId];
}

function pickCommandEmoji(cmdName, command, reactCfg) {
  if (reactCfg.mode === "fixed") return reactCfg.emoji || "⚡";
  if (reactCfg.customMap && reactCfg.customMap[cmdName]) return reactCfg.customMap[cmdName];
  if (DEFAULT_COMMAND_EMOJIS[cmdName]) return DEFAULT_COMMAND_EMOJIS[cmdName];

  const category = (command?.category || "").toLowerCase();
  if (category.includes("sticker")) return "🎨";
  if (category.includes("media") || category.includes("video")) return "🎬";
  if (category.includes("music") || category.includes("audio")) return "🎵";
  if (category.includes("social")) return "🔎";
  if (category.includes("owner")) return "👑";
  if (category.includes("group")) return "👥";

  return reactCfg.emoji || "⚡";
}

async function runCommandSafely(command, cmdName, prefix, sock, msg, ctx) {
  if (!command || typeof command.execute !== "function") return;
  try {
    await command.execute(sock, msg, ctx);
  } catch (err) {
    console.error(`[CMD ERROR] ${cmdName}:`, err?.message || err);
    try {
      await sock.sendMessage(
        ctx.jid,
        { text: `⚠️ *${prefix}${cmdName}* چلانے میں مسئلہ آیا: ${err?.message || err}` },
        { quoted: msg }
      );
    } catch (_) {}
  }
}

async function handleMessage(sock, msg, commands, runtime, config = baseConfig) {
  const cfg = config || baseConfig;
  if (!msg || !msg.message) return;

  const jid = msg.key?.remoteJid;
  if (!jid || jid === "status@broadcast") return;

  const isFromMe = Boolean(msg.key?.fromMe);
  const senderJid = extractSenderJid(msg, sock);
  const owner = checkOwner(msg, senderJid, sock, cfg);

  const currentMode = readCurrentMode(runtime?.mode || cfg.botMode || cfg.mode || "public");
  if (runtime) runtime.mode = currentMode;

  const sessionId = runtime?.sessionId || "default";
  const prefix = runtime?.prefix || modeStore.getPrefix?.() || cfg.prefix || ".";
  const text = extractMessageText(msg).trim();

  if (!text.startsWith(prefix)) return;

  const withoutPrefix = text.slice(prefix.length).trim();
  if (!withoutPrefix) return;

  const { cmdName, args } = normalizeCommandAndArgs(withoutPrefix);
  if (!cmdName) return;

  const command = resolveCommand(commands, cmdName);
  if (!command) return;

  if (command.ownerOnly && !owner) return;

  const isModeCmd = ["mode", "public", "private", "ctrl", "repair"].includes(cmdName);
  if (!isModeCmd && botControl && typeof botControl.isCommandAllowed === "function") {
    const gate = botControl.isCommandAllowed(cmdName, owner);
    if (!gate.allowed) return;
  } else if (currentMode === "private" && !owner && !isModeCmd) {
    return;
  }

  const reactCfg = getReactSettings(sessionId);
  if (reactCfg.enabled) {
    const chosenEmoji = pickCommandEmoji(cmdName, command, reactCfg);
    try {
      await sock.sendMessage(jid, { react: { text: chosenEmoji, key: msg.key } });
    } catch (_) {}
  }

  const media =
    mediaHandlers?.detectMedia?.(msg) ||
    mediaLib?.detectMedia?.(msg) ||
    mediaHelper?.findMediaNode?.(msg) ||
    null;

  const ctx = {
    sock,
    msg,
    jid,
    chatJid: jid,
    sender: senderJid,
    senderJid,
    isOwner: owner,
    isFromMe,
    prefix,
    mode: currentMode,
    sessionId,
    commandName: cmdName,
    rawText: text,
    text,
    args,
    argsText: args.join(" "),
    media,
    runtime,
    commands,
    registry: commands,
    downloadMedia: async () => {
      if (mediaHandlers?.downloadTarget) {
        const res = await mediaHandlers.downloadTarget(msg).catch(() => null);
        if (res?.buffer) return res.buffer;
      }
      if (media?.node && mediaLib?.downloadWaMedia) {
        const buf = await mediaLib.downloadWaMedia(media.node, media.type).catch(() => null);
        if (buf) return buf;
      }
      if (media?.node && mediaHelper?.downloadMediaBuffer) {
        return mediaHelper.downloadMediaBuffer(media).catch(() => null);
      }
      return null;
    },
    getReactSettings: () => getReactSettings(sessionId),
    setReactSettings: (patch) => setReactSettings(sessionId, patch),
    config: cfg
  };

  await runCommandSafely(command, cmdName, prefix, sock, msg, ctx);
}

module.exports = {
  handleMessage,
  getReactSettings,
  setReactSettings,
  DEFAULT_COMMAND_EMOJIS,
  COMMAND_ALIAS_MAP
};
