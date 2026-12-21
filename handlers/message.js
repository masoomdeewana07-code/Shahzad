const baseConfig = require("../config");
const modeStore = require("../lib/modeStore");
const database = require("../lib/database");
const { isOwner } = require("../lib/permissions");
const mediaHandlers = require("./media");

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

const DEFAULT_COMMAND_EMOJIS = {
  menu: "📜",
  help: "📜",
  list: "📜",
  ping: "🏓",
  speed: "⚡",
  status: "📊",
  alive: "✅",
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
  dp: "🖼️",
  vv: "🔓",
  viewonce: "🔓",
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
  mode: "⚙️",
  public: "🌍",
  private: "🔒",
  react: "😎",
  autoreact: "😎",
  rx: "😎",
  calc: "🧮",
  coin: "🪙",
  dice: "🎲",
  time: "🕒"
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

function resolveCommand(commands, cmdName) {
  if (!commands) return null;
  if (typeof commands.resolve === "function") {
    return commands.resolve(cmdName);
  }
  if (commands.commands instanceof Map) {
    if (commands.commands.has(cmdName)) return commands.commands.get(cmdName);
    const primary = commands.aliases?.get?.(cmdName);
    return primary ? commands.commands.get(primary) || null : null;
  }
  if (commands instanceof Map) {
    return commands.get(cmdName) || null;
  }
  if (typeof commands === "object") {
    return commands[cmdName] || null;
  }
  return null;
}

function getReactSettings(sessionId = "default") {
  const db = readSettingsDb();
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
  if (reactCfg.mode === "fixed") {
    return reactCfg.emoji || "⚡";
  }
  if (reactCfg.customMap && reactCfg.customMap[cmdName]) {
    return reactCfg.customMap[cmdName];
  }
  if (DEFAULT_COMMAND_EMOJIS[cmdName]) {
    return DEFAULT_COMMAND_EMOJIS[cmdName];
  }

  const category = (command?.category || "").toLowerCase();
  if (category.includes("sticker")) return "🎨";
  if (category.includes("media") || category.includes("video")) return "🎬";
  if (category.includes("music") || category.includes("audio")) return "🎵";
  if (category.includes("social")) return "🔎";
  if (category.includes("owner")) return "👑";
  if (category.includes("group")) return "👥";

  return reactCfg.emoji || "⚡";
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
  const [rawName, ...args] = withoutPrefix.split(/\s+/);
  const cmdName = (rawName || "").toLowerCase();
  if (!cmdName) return;

  const isModeCmd = ["mode", "public", "private", "botmode"].includes(cmdName);

  // Private mode: sirf owner / apne number ki baat manega, baaki sab ke liye khamosh
  if (currentMode === "private" && !owner && !isModeCmd) {
    return;
  }

  const command = resolveCommand(commands, cmdName);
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

  const media = mediaHandlers?.detectMedia
    ? mediaHandlers.detectMedia(msg)
    : mediaLib?.detectMedia
      ? mediaLib.detectMedia(msg)
      : null;

  const ctx = {
    sock,
    msg,
    jid,
    chatJid: jid,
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
    downloadMedia: async () => {
      if (mediaHandlers?.downloadTarget) {
        const res = await mediaHandlers.downloadTarget(msg);
        return res?.buffer || null;
      }
      if (media?.node && mediaLib?.downloadWaMedia) {
        return mediaLib.downloadWaMedia(media.node, media.type);
      }
      return null;
    },
    getReactSettings: () => getReactSettings(sessionId),
    setReactSettings: (patch) => setReactSettings(sessionId, patch),
    config: cfg
  };

  if (typeof command.execute === "function") {
    if (command.execute.length >= 2) {
      await command.execute(sock, msg, ctx);
    } else {
      await command.execute(ctx);
    }
  }
}

module.exports = {
  handleMessage,
  getReactSettings,
  setReactSettings,
  DEFAULT_COMMAND_EMOJIS
};
