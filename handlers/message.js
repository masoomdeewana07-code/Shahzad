const baseConfig = require("../config");
const modeStore = require("../lib/modeStore");
const database = require("../lib/database");
const { isOwner } = require("../lib/permissions");
const mediaHandlers = require("./media");
const { handleAntiLink } = require("../lib/antiLink");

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

const DEFAULT_PREFIXES = [".", "!", "/", "#"];
const SEEN_MSG_TTL_MS = 15000;
const seenMessages = new Map();
const cooldownMap = new Map();

const DEFAULT_COMMAND_EMOJIS = {
  aconv: "🎧", add: "➕", addqueue: "📥",
  admin: "👑", admins: "🛡️", alive: "✅",
  antilink: "🛡️", apicheck: "🌐", as: "🔊",
  audio: "🎵", audiocheck: "🔊", audioconvert: "🎧",
  audiosticker: "🎧", autoadd: "🔁", autoreact: "😎",
  ban: "⛔", bangroup: "🚫", bannedgroups: "🚫",
  banlist: "📋", bigbroadcast: "📢", calc: "🧮",
  checkban: "🔍", clearaddqueue: "🧹", clearbans: "🧹",
  clearmembers: "🧹", close: "🔒", cmdlist: "🧩",
  coin: "🪙", creator: "👑", ctrl: "🎛️",
  demote: "⬇️", dice: "🎲", dp: "🖼️",
  envcheck: "🔐", fb: "📘", ffmpegcheck: "🎬",
  film: "🎥", gban: "🌐", gbanlist: "🌐",
  gc: "🧹", ghostkick: "👻", glink: "🔗",
  groupban: "🚫", groupunban: "✅", help: "📜",
  hidetag: "🙈", ig: "📸", img: "🖼️",
  insta: "📸", k: "👢", kick: "👢",
  kickall: "💥", kickbots: "🤖",
  kicknonadmins: "🧹", kickwarn: "⚠️",
  list: "📜", listall: "📋", lo: "❤️",
  love: "❤️", m: "📜", me: "🎙️",
  mentionall: "📢", menu: "📜", mode: "⚙️",
  movie: "🎥", mp3: "🎧", myvoice: "🎙️",
  open: "🔓", owner: "👑", photo: "🖼️",
  ping: "🏓", play: "🎵", playaudio: "🎵",
  playvideo: "🎬", private: "🔒", promote: "⬆️",
  public: "🌍", react: "😎", remove: "👢",
  repair: "🔧", report: "🚨", revoke: "♻️",
  rk: "👢", runadd: "🚀", rvo: "🔓",
  rx: "😎", s: "🎨", searchyt: "🔎",
  simage: "🎨", song: "🎵", speaker: "🔊",
  speed: "⚡", ss: "🔊", ssticker: "🔊",
  status: "📊", sticker: "🎨", stickervideo: "🎞️",
  sv: "🎞️", sysinfo: "🖥️", tagadmins: "🛡️",
  tagall: "📢", tagallnum: "📢", taglines: "📢",
  time: "🕒", tiktok: "🎵", toaudio: "🎧",
  tomp3: "🎧", tt: "🎵", tts: "🗣️",
  unban: "✅", unglobalban: "✅", ungroup: "✅",
  unwarn: "✅", video: "🎬", videoaudio: "🎧",
  voice: "🎙️",
  warn: "⚠️", warns: "⚠️", wipegroup: "💥",
  yt: "▶️", ytmp4: "🎬", yts: "🔎",
  ytsearch: "🔎",
  addvoice: "🎙️", audioconvert: "🎧", bug: "🐞",
  delvoice: "🗑️", freepack: "🎁", "8ball": "🎱",
  coin: "🪙", rules: "📜", jid: "🆔", link: "🔗",
  listvoice: "🎙️", love: "💖", movie: "🎬",
  ctrl: "🎛️", repair: "🔧", pair: "🔑",
  ssticker: "🔊", upper: "🔠", tomp3: "🎧",
  calc: "🧮", tts: "🗣️", update: "🔄",
  time: "🕒", vv: "🛡️", welcome: "🌸",
  yts: "🔎", antidelete: "🛡️", antidel: "🛡️",
  deletedalert: "🛡️"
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
  rx: "react",
  remove: "k",
  rk: "k",
  wipegroup: "kickall",
  clearmembers: "kickall",
  tagallnum: "tagall",
  taglines: "tagall",
  listall: "tagall",
  mentionall: "tagall",
  tagadmins: "admins",
  globalban: "gban",
  groupban: "bangroup",
  groupunban: "ungroup",
  speed: "ping"
};

const MODE_BYPASS_COMMANDS = new Set([
  "mode", "public", "private", "ctrl", "repair",
  "envcheck", "apicheck", "ffmpegcheck",
  "audiocheck", "cmdlist", "sysinfo",
  "status", "ping", "gc"
]);

function normalizeId(jid = "") {
  return String(jid || "")
    .split(":")[0]
    .split("@")[0]
    .trim();
}

function getSenderAliases(msg, sock) {
  const key = msg?.key || {};

  const aliases = [
    key.participant,
    key.participantAlt
  ];

  if (key.fromMe) {
    aliases.push(
      sock?.user?.id,
      sock?.user?.lid
    );
  }

  return [...new Set(
    aliases.filter(value =>
      typeof value === "string" && value.trim()
    )
  )];
}

function cleanupSeenMessages(now = Date.now()) {
  if (seenMessages.size < 200) return;

  for (const [id, ts] of seenMessages.entries()) {
    if (now - ts > SEEN_MSG_TTL_MS) {
      seenMessages.delete(id);
    }
  }
}

function isDuplicateMessage(msg) {
  const id = msg?.key?.id;
  const chat = msg?.key?.remoteJid;

  if (!id || !chat) return false;

  const now = Date.now();
  cleanupSeenMessages(now);

  const key = `${chat}:${id}`;
  const prev = seenMessages.get(key);

  if (prev && now - prev < SEEN_MSG_TTL_MS) {
    return true;
  }

  seenMessages.set(key, now);
  return false;
}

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

function readCurrentMode(fallbackMode, sessionId) {
  if (typeof modeStore.getMode === "function") {
    return modeStore.getMode(sessionId);
  }

  if (typeof modeStore.readMode === "function") {
    return modeStore.readMode(fallbackMode);
  }

  return String(fallbackMode || "public").toLowerCase() === "private"
    ? "private"
    : "public";
}

function extractMessageText(msg) {
  if (textLib && typeof textLib.extractText === "function") {
    const t = textLib.extractText(msg);
    if (t) return String(t);
  }

  const m = msg?.message || {};

  return String(
    m.conversation ||
    m.extendedTextMessage?.text ||
    m.imageMessage?.caption ||
    m.videoMessage?.caption ||
    m.documentMessage?.caption ||
    m.buttonsResponseMessage?.selectedButtonId ||
    m.listResponseMessage?.singleSelectReply?.selectedRowId ||
    m.templateButtonReplyMessage?.selectedId ||
    ""
  );
}

function extractSenderJid(msg, sock) {
  if (textLib && typeof textLib.getSenderJid === "function") {
    const s = textLib.getSenderJid(msg, sock);
    if (s) return s;
  }

  if (msg?.key?.fromMe && sock?.user?.id) {
    return sock.user.id;
  }

  const chatJid = msg?.key?.remoteJid || "";

  if (chatJid.endsWith("@g.us")) {
    return (
      msg?.key?.participant ||
      msg?.key?.participantAlt ||
      chatJid
    );
  }

  return chatJid;
}

function checkOwner(msg, senderJid, sock, cfg) {
  if (msg?.key?.fromMe) return true;

  const botNum = normalizeId(
    sock?.user?.id || sock?.user?.lid || ""
  );

  const senderNum = normalizeId(senderJid);

  if (botNum && senderNum && botNum === senderNum) {
    return true;
  }

  try {
    if (isOwner(senderJid, sock)) return true;
  } catch (_) {}

  try {
    if (isOwner(senderJid, cfg, sock)) return true;
  } catch (_) {}

  return false;
}

function matchPrefix(text, primaryPrefix) {
  const prefixes = [
    ...new Set([primaryPrefix, ...DEFAULT_PREFIXES].filter(Boolean))
  ];

  for (const prefix of prefixes) {
    if (text.startsWith(prefix)) return prefix;
  }

  return null;
}

function normalizeCommandAndArgs(withoutPrefix) {
  const rules = [
    [/^sound\s+sticker\b/i, "ssticker"],
    [/^audio\s+sticker\b/i, "ssticker"],
    [/^play\s+video\s+song\b/i, "video"],
    [/^play\s+audio\s+song\b/i, "play"],
    [/^kick\s+all\b/i, "kickall"],
    [/^tag\s+all\b/i, "tagall"],
    [/^ban\s+group\b/i, "bangroup"],
    [/^global\s+ban\b/i, "gban"]
  ];

  for (const [regex, mappedCmd] of rules) {
    if (regex.test(withoutPrefix)) {
      const rest = withoutPrefix.replace(regex, "").trim();

      return {
        cmdName: mappedCmd,
        args: rest ? rest.split(/\s+/) : []
      };
    }
  }

  const [rawName, ...args] = withoutPrefix.split(/\s+/);
  const cmdName = (rawName || "").toLowerCase();

  return { cmdName, args };
}

function resolveCommand(commands, cmdName) {
  if (!commands || !cmdName) return null;

  const candidates = [
    cmdName,
    COMMAND_ALIAS_MAP[cmdName]
  ].filter(Boolean);

  for (const key of candidates) {
    if (typeof commands.resolve === "function") {
      const hit = commands.resolve(key);
      if (hit) return hit;
    }

    if (commands.lookup instanceof Map && commands.lookup.has(key)) {
      return commands.lookup.get(key);
    }

    if (commands.commands instanceof Map) {
      if (commands.commands.has(key)) {
        return commands.commands.get(key);
      }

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

  const nextReact = {
    ...(db.react || {})
  };

  nextReact[sessionId] = {
    ...current,
    ...patch,
    customMap: patch.customMap ?? current.customMap
  };

  writeSettingsDb({
    ...db,
    react: nextReact
  });

  return nextReact[sessionId];
}

function pickCommandEmoji(cmdName, command, reactCfg) {
  if (reactCfg.mode === "fixed") {
    return reactCfg.emoji || "⚡";
  }

  const primaryName = String(command?.name || cmdName || "").toLowerCase();
  const customMap = reactCfg.customMap || {};

  if (customMap[cmdName]) return customMap[cmdName];
  if (customMap[primaryName]) return customMap[primaryName];

  if (DEFAULT_COMMAND_EMOJIS[cmdName]) {
    return DEFAULT_COMMAND_EMOJIS[cmdName];
  }
  if (DEFAULT_COMMAND_EMOJIS[primaryName]) {
    return DEFAULT_COMMAND_EMOJIS[primaryName];
  }

  const category = (command?.category || "").toLowerCase();

  if (category.includes("sticker")) return "🎨";
  if (category.includes("media") || category.includes("video")) return "🎬";
  if (category.includes("music") || category.includes("audio")) return "🎵";
  if (category.includes("social") || category.includes("tech")) return "🩺";
  if (category.includes("owner")) return "👑";
  if (category.includes("group")) return "👥";

  return reactCfg.emoji || "⚡";
}

function checkCooldown(command, cmdName, senderJid, jid) {
  const cdMs = Number(command?.cooldownMs || 0);

  if (!cdMs || cdMs <= 0) return false;

  const key = `${cmdName}:${normalizeId(senderJid) || jid}`;
  const now = Date.now();
  const until = cooldownMap.get(key) || 0;

  if (now < until) return true;

  cooldownMap.set(key, now + cdMs);
  return false;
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
        {
          text: `⚠️ *${prefix}${cmdName}* failed: ${err?.message || "Unknown error"}`
        },
        { quoted: msg }
      );
    } catch (_) {}
  }
}

async function handleMessage(
  sock,
  msg,
  commands,
  runtime,
  config = baseConfig
) {
  const cfg = config || baseConfig;

  if (!msg || !msg.message) return;

  const jid = msg.key?.remoteJid;

  if (!jid || jid === "status@broadcast") return;
  if (isDuplicateMessage(msg)) return;

  const isFromMe = Boolean(msg.key?.fromMe);
  const senderJid = extractSenderJid(msg, sock);
  const senderAliases = getSenderAliases(msg, sock);

  const senderAltJid =
    msg.key?.participantAlt ||
    senderAliases.find(alias => alias !== senderJid) ||
    "";

  const owner = checkOwner(msg, senderJid, sock, cfg);

  const sessionId = runtime?.sessionId || "default";

  const currentMode = readCurrentMode(
    runtime?.mode || cfg.botMode || cfg.mode || "public",
    sessionId
  );

  if (runtime) {
    runtime.mode = currentMode;
  }

  const text = extractMessageText(msg).trim();
  const isGroup = jid.endsWith("@g.us");

  // Check anti-link on all group messages, not only commands.
  if (isGroup && text) {
    try {
      const handled = await handleAntiLink(sock, msg, {
        text,
        senderJid,
        senderAltJid,
        senderAliases,
        isOwner: owner,
        sessionId
      });

      if (handled) return;
    } catch (error) {
      console.error("[ANTILINK HANDLER ERROR]", error?.stack || error);
    }
  }

  if (currentMode === "private" && !owner) {
    return;
  }

  const primaryPrefix =
    runtime?.prefix ||
    modeStore.getPrefix?.(sessionId) ||
    cfg.prefix ||
    ".";

  const prefix = matchPrefix(text, primaryPrefix);

  if (!prefix) return;

  const withoutPrefix = text.slice(prefix.length).trim();
  if (!withoutPrefix) return;

  const { cmdName, args } = normalizeCommandAndArgs(withoutPrefix);

  if (!cmdName) return;

  const command = resolveCommand(commands, cmdName);

  if (!command) return;

  if (command.ownerOnly && !owner) {
    await sock.sendMessage(
      jid,
      { text: "This command is restricted to the bot owner." },
      { quoted: msg }
    ).catch(() => {});
    return;
  }

  if (command.groupOnly && !isGroup) {
    await sock.sendMessage(
      jid,
      { text: "This command can only be used in groups." },
      { quoted: msg }
    ).catch(() => {});
    return;
  }

  if (
    botControl &&
    typeof botControl.isCommandAllowed === "function"
  ) {
    const gate = botControl.isCommandAllowed(cmdName, owner);

    if (!gate.allowed) return;
  }

  if (!owner && checkCooldown(command, cmdName, senderJid, jid)) {
    return;
  }

  const reactCfg = getReactSettings(sessionId);

  if (reactCfg.enabled) {
    const chosenEmoji = pickCommandEmoji(
      cmdName,
      command,
      reactCfg
    );

    try {
      await sock.sendMessage(jid, {
        react: {
          text: chosenEmoji,
          key: msg.key
        }
      });
    } catch (_) {}
  }

  const media =
    mediaHandlers?.detectMedia?.(msg) ||
    mediaLib?.detectMedia?.(msg) ||
    mediaHelper?.findMediaNode?.(msg) ||
    null;

  const contextInfo =
    msg.message?.extendedTextMessage?.contextInfo ||
    msg.message?.imageMessage?.contextInfo ||
    msg.message?.videoMessage?.contextInfo ||
    msg.message?.documentMessage?.contextInfo ||
    msg.message?.stickerMessage?.contextInfo ||
    {};

  const quotedMessage = contextInfo?.quotedMessage || null;
  const store = runtime?.store || sock?.store || null;

  const ctx = {
    sock,
    msg,
    jid,
    chatJid: jid,
    isGroup,
    sender: senderJid,
    senderJid,
    senderAltJid,
    senderAliases,
    mentionedJid: contextInfo.mentionedJid || [],
    isOwner: owner,
    isFromMe,
    prefix,
    mode: currentMode,
    sessionId,
    commandName: cmdName,
    command: cmdName,
    rawText: text,
    text,
    args,
    argsText: args.join(" "),
    media,
    quotedMessage,
    store,
    runtime,
    commands,
    registry: commands,

    downloadMedia: async () => {
      if (mediaHandlers?.downloadTarget) {
        const res = await mediaHandlers.downloadTarget(msg).catch(() => null);

        if (res?.buffer) {
          return res.buffer;
        }
      }

      if (media?.node && mediaLib?.downloadWaMedia) {
        const buf = await mediaLib.downloadWaMedia(
          media.node,
          media.type
        ).catch(() => null);

        if (buf) return buf;
      }

      if (media?.node && mediaHelper?.downloadMediaBuffer) {
        return mediaHelper.downloadMediaBuffer(media).catch(() => null);
      }

      return null;
    },

    getReactSettings: () => getReactSettings(sessionId),

    setReactSettings: patch =>
      setReactSettings(sessionId, patch),

    config: cfg
  };

  await runCommandSafely(
    command,
    cmdName,
    prefix,
    sock,
    msg,
    ctx
  );
}

module.exports = {
  handleMessage,
  getReactSettings,
  setReactSettings,
  DEFAULT_COMMAND_EMOJIS,
  COMMAND_ALIAS_MAP
};
