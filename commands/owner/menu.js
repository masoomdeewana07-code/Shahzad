const fs = require("fs");
const path = require("path");
const config = require("../../config");

let modeStore = null;
try {
  modeStore = require("../../lib/modeStore");
} catch (_) {
  modeStore = null;
}

const MENU_GROUPS = [
  {
    title: "🎵 MUSIC & VIDEO",
    commands: [".play", ".song", ".video", ".playvideo", ".playaudio", ".audio", ".movie"]
  },
  {
    title: "🎨 STICKER & SOUND",
    commands: [".sticker", ".s", ".simage", ".soundsticker", ".audiosticker", ".sound", ".mediainfo"]
  },
  {
    title: "🎧 AUDIO & VIEW ONCE",
    commands: [".tomp3", ".mp3", ".toaudio", ".videoaudio", ".vv", ".viewonce", ".dp", ".pp"]
  },
  {
    title: "👥 GROUP MANAGEMENT",
    commands: [".tagall", ".hidetag", ".admins", ".groupinfo", ".kick", ".k", ".promote", ".demote", ".mute", ".unmute"]
  },
  {
    title: "🛡️ GROUP SECURITY",
    commands: [".antilink on", ".antilink off", ".welcome on", ".welcome off", ".react on", ".react off"]
  },
  {
    title: "😂 FUN & ENTERTAINMENT",
    commands: [".joke", ".shayari", ".poetry", ".quote", ".fact", ".dice", ".coin", ".flip", ".random"]
  },
  {
    title: "📝 TEXT & CONVERTER TOOLS",
    commands: [".count", ".upper", ".lower", ".reverse", ".trim", ".encode", ".base64", ".decode", ".uuid"]
  },
  {
    title: "🤖 AI & SUPPORT",
    commands: [".ai", ".bug"]
  },
  {
    title: "📊 BOT INFORMATION",
    commands: [".ping", ".p", ".alive", ".uptime", ".runtime", ".status", ".health", ".time", ".date", ".owner"]
  },
  {
    title: "👑 OWNER & BOT SETTINGS",
    commands: [".mode", ".mode public", ".mode private"]
  },
  {
    title: "🎙️ PERSONAL AUDIO",
    commands: [".me"]
  },
  {
    title: "📖 MENU SHORTCUTS",
    commands: [".menu", ".m", ".help"]
  }
];

const TOTAL_COMMANDS = MENU_GROUPS.reduce((total, group) => total + group.commands.length, 0);

function getRegistryCount(context = {}, registry = null) {
  const src = registry || context.registry || context.commands;
  if (!src) return null;
  if (typeof src.primaryCount === "number") return src.primaryCount;
  if (typeof src.count === "number") return src.count;
  if (src.commands instanceof Map) return src.commands.size;
  if (src instanceof Map) return src.size;
  return null;
}

function getUptime() {
  const total = Math.floor(process.uptime());
  const days = Math.floor(total / 86400);
  const hours = Math.floor((total % 86400) / 3600);
  const minutes = Math.floor((total % 3600) / 60);
  const seconds = total % 60;
  return `${days}d ${hours}h ${minutes}m ${seconds}s`;
}

function getTime() {
  const tz = config.timezone || process.env.TIMEZONE || "Asia/Karachi";
  try {
    return new Intl.DateTimeFormat("en-PK", {
      timeZone: tz,
      hour: "2-digit",
      minute: "2-digit",
      second: "2-digit",
      hour12: true
    }).format(new Date());
  } catch {
    return new Date().toLocaleTimeString();
  }
}

function escapeRegExp(str) {
  return String(str).replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function resolvePrefix(context = {}) {
  if (context.prefix) return String(context.prefix);
  if (modeStore && typeof modeStore.getPrefix === "function") {
    return String(modeStore.getPrefix());
  }
  return String(config.prefix || process.env.PREFIX || ".");
}

function resolveMode(context = {}) {
  if (context.mode) return String(context.mode).toUpperCase();
  if (context.settings?.bot_mode) return String(context.settings.bot_mode).toUpperCase();
  if (modeStore && typeof modeStore.getMode === "function") {
    return String(modeStore.getMode()).toUpperCase();
  }
  return String(config.botMode || process.env.BOT_MODE || "PUBLIC").toUpperCase();
}

function buildHeader(context = {}, registryCount = null) {
  const prefix = resolvePrefix(context);
  const mode = resolveMode(context);
  const botName = config.botName || process.env.BOT_NAME || "SHAHZAD MD";
  const ownerName = config.ownerName || process.env.OWNER_NAME || "SHAHZAD ZAKHMI";
  const ownerContact = config.ownerContact || process.env.OWNER_CONTACT || "SET_OWNER_CONTACT_IN_RAILWAY_ENV";
  const realCount = typeof registryCount === "number" ? registryCount : getRegistryCount(context);
  const totalLabel = typeof realCount === "number" ? `${realCount} registered (${TOTAL_COMMANDS} listed)` : TOTAL_COMMANDS;

  return [
    "╭━━━〔 ✨ SHAHZAD MD ✨ 〕━━━╮",
    "┃",
    "┃  بِسْمِ اللّٰهِ الرَّحْمٰنِ الرَّحِيْمِ",
    "┃",
    `┃  🤖 BOT: ${botName}`,
    `┃  👑 OWNER: ${ownerName}`,
    `┃  📞 CONTACT: ${ownerContact}`,
    `┃  ⚙️ MODE: ${mode}`,
    `┃  🔰 PREFIX: ${prefix}`,
    `┃  ⏱️ UPTIME: ${getUptime()}`,
    `┃  🕒 TIME: ${getTime()}`,
    `┃  📚 COMMANDS: ${totalLabel}`,
    "┃",
    "╰━━━━━━━━━━━━━━━━━━━━━━╯",
    "",
    "✨ Welcome to SHAHZAD MD",
    "📌 ہر کمانڈ الگ لائن پر لکھی گئی ہے۔",
    "👇 مکمل کمانڈ لسٹ نیچے دیکھیں۔"
  ].join("\n");
}

function buildCommandList(context = {}) {
  const prefix = resolvePrefix(context);
  const prefixRegex = new RegExp(`^${escapeRegExp(prefix)}`);

  const sections = MENU_GROUPS.map((group) => {
    const commands = group.commands.map((command) => {
      const normalized = command.replace(/^\./, prefix);
      const finalCmd = prefixRegex.test(normalized)
        ? normalized
        : `${prefix}${command.replace(/^\./, "")}`;
      return `┃  🔹 ${finalCmd}`;
    });

    return [
      `╭━━━〔 ${group.title} 〕━━━╮`,
      ...commands,
      "╰━━━━━━━━━━━━━━━━━━━━━━╯"
    ].join("\n");
  });

  const channelName = config.channelName || process.env.CHANNEL_NAME || "Shahzad Zakhmi";
  const channelUrl = config.channelUrl || process.env.CHANNEL_URL || "";

  return [
    "✨ SHAHZAD MD — COMPLETE MENU ✨",
    "",
    ...sections,
    "",
    "╭━━━〔 📢 OFFICIAL CHANNEL 〕━━━╮",
    `┃  ${channelName}`,
    channelUrl ? `┃  ${channelUrl}` : "┃  Official channel link not configured",
    "╰━━━━━━━━━━━━━━━━━━━━━━╯",
    "",
    `👑 ${config.ownerName || process.env.OWNER_NAME || "SHAHZAD ZAKHMI"}`,
    "✨ THANK YOU FOR USING SHAHZAD MD ✨"
  ].join("\n\n");
}

async function sendTextSafe(sock, chat, reply, msg, text) {
  if (sock && chat && typeof sock.sendMessage === "function") {
    await sock.sendMessage(chat, { text }, msg ? { quoted: msg } : undefined);
    return;
  }
  if (typeof reply === "function") {
    await reply(text);
  }
}

function resolveMenuImage() {
  const candidates = [
    path.join(__dirname, "../design_02_panel_2.png"),
    path.join(__dirname, "../../design_02_panel_2.png")
  ];
  return candidates.find((p) => fs.existsSync(p)) || null;
}

async function menuCommand(context = {}, registry = null) {
  const sock = context.sock;
  const chat = context.chat || context.jid || context.chatJid;
  const reply = context.reply;
  const msg = context.msg;

  const header = buildHeader(context, getRegistryCount(context, registry));
  const commandList = buildCommandList(context);
  const localImage = resolveMenuImage();

  if (sock && chat && typeof sock.sendMessage === "function") {
    let sentImage = false;

    if (localImage) {
      try {
        await sock.sendMessage(
          chat,
          {
            image: fs.readFileSync(localImage),
            mimetype: "image/png",
            caption: header
          },
          msg ? { quoted: msg } : undefined
        );
        sentImage = true;
      } catch (error) {
        console.error("[SHAHZAD MD MENU LOCAL IMAGE ERROR]", error.message);
      }
    }

    if (!sentImage && config.menuImageUrl) {
      try {
        await sock.sendMessage(
          chat,
          {
            image: { url: config.menuImageUrl },
            caption: header
          },
          msg ? { quoted: msg } : undefined
        );
        sentImage = true;
      } catch (error) {
        console.error("[SHAHZAD MD MENU URL IMAGE ERROR]", error.message);
      }
    }

    if (!sentImage) {
      await sendTextSafe(sock, chat, reply, msg, header);
    }
  } else {
    await sendTextSafe(sock, chat, reply, msg, header);
  }

  if (config.menuHiddenList !== false) {
    await sendTextSafe(sock, chat, reply, msg, commandList);
  }
  return `${header}\n\n${commandList}`;
}

async function execute(arg1, arg2, arg3) {
  if (arg1 && typeof arg1 === "object" && (arg1.reply || arg1.chatJid || arg1.sock)) {
    return menuCommand(arg1, arg2 || null);
  }
  const sock = arg1;
  const msg = arg2;
  const ctx = arg3 || {};
  return menuCommand(
    {
      ...ctx,
      sock: sock || ctx.sock,
      msg: msg || ctx.msg,
      chat: ctx.chat || ctx.jid || ctx.chatJid || msg?.key?.remoteJid
    },
    ctx.registry || ctx.commands || null
  );
}

module.exports = {
  name: "menu",
  aliases: ["m", "help"],
  category: "owner",
  description: "Show full SHAHZAD MD command menu",
  buildHeader,
  buildCommandList,
  execute,
  run: execute
};
