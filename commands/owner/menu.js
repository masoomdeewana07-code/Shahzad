const fs = require("fs");
const path = require("path");

function loadConfig() {
  const candidates = ["../../config", "../config", "../../config.js", "../config.js"];
  for (const candidate of candidates) {
    try {
      return require(candidate);
    } catch (_) {
      // Try next path
    }
  }
  return {};
}

const config = loadConfig();

// ==========================================
// SHAHZAD MD — PROFESSIONAL FULL MENU
// ==========================================

const MENU_GROUPS = [
  {
    title: "🎵 MUSIC & VIDEO",
    commands: [
      ".play",
      ".song",
      ".video",
      ".playvideo",
      ".playaudio",
      ".audio",
      ".movie"
    ]
  },
  {
    title: "🎨 STICKER & SOUND",
    commands: [
      ".sticker",
      ".s",
      ".simage",
      ".soundsticker",
      ".as",
      ".sound",
      ".mediainfo"
    ]
  },
  {
    title: "👥 GROUP MANAGEMENT",
    commands: [
      ".tagall",
      ".hidetag",
      ".admins",
      ".groupinfo",
      ".kick",
      ".k",
      ".promote",
      ".demote",
      ".mute",
      ".unmute"
    ]
  },
  {
    title: "🛡️ GROUP SECURITY",
    commands: [
      ".antilink on",
      ".antilink off",
      ".welcome on",
      ".welcome off",
      ".react on",
      ".react off"
    ]
  },
  {
    title: "😂 FUN & ENTERTAINMENT",
    commands: [
      ".joke",
      ".shayari",
      ".poetry",
      ".quote",
      ".fact",
      ".dice",
      ".coin",
      ".flip",
      ".random"
    ]
  },
  {
    title: "📝 TEXT & CONVERTER TOOLS",
    commands: [
      ".count",
      ".upper",
      ".lower",
      ".reverse",
      ".trim",
      ".encode",
      ".base64",
      ".decode",
      ".uuid"
    ]
  },
  {
    title: "🤖 AI & SUPPORT",
    commands: [
      ".ai",
      ".bug"
    ]
  },
  {
    title: "📊 BOT INFORMATION",
    commands: [
      ".ping",
      ".p",
      ".alive",
      ".uptime",
      ".runtime",
      ".status",
      ".health",
      ".time",
      ".date",
      ".owner"
    ]
  },
  {
    title: "👑 OWNER & BOT SETTINGS",
    commands: [
      ".mode",
      ".mode public",
      ".mode private"
    ]
  },
  {
    title: "🎙️ PERSONAL AUDIO",
    commands: [
      ".me"
    ]
  },
  {
    title: "📖 MENU SHORTCUTS",
    commands: [
      ".menu",
      ".m",
      ".help"
    ]
  }
];

const TOTAL_COMMANDS = MENU_GROUPS.reduce(
  (total, group) => total + group.commands.length,
  0
);

function getUptime() {
  const total = Math.floor(process.uptime());
  const days = Math.floor(total / 86400);
  const hours = Math.floor((total % 86400) / 3600);
  const minutes = Math.floor((total % 3600) / 60);
  const seconds = total % 60;
  return `${days}d ${hours}h ${minutes}m ${seconds}s`;
}

function getTime() {
  const tz = config.timezone || config.TIMEZONE || "Asia/Karachi";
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

function buildHeader(context = {}) {
  const prefix = context.prefix || config.prefix || config.PREFIX || process.env.PREFIX || ".";
  const mode = String(
    context.mode ||
    context.settings?.bot_mode ||
    config.mode ||
    config.DEFAULT_MODE ||
    process.env.DEFAULT_MODE ||
    "PUBLIC"
  ).toUpperCase();

  const botName = config.botName || config.BOT_NAME || process.env.BOT_NAME || "SHAHZAD MD";
  const ownerName = config.ownerName || config.OWNER_NAME || process.env.OWNER_NAME || "SHAHZAD JAKHMI";

  return [
    "╭━━━〔 ✨ SHAHZAD MD ✨ 〕━━━╮",
    "┃",
    "┃  بِسْمِ اللّٰهِ الرَّحْمٰنِ الرَّحِيْمِ",
    "┃",
    `┃  🤖 BOT: ${botName}`,
    `┃  👑 OWNER: ${ownerName}`,
    `┃  ⚙️ MODE: ${mode}`,
    `┃  🔰 PREFIX: ${prefix}`,
    `┃  ⏱️ UPTIME: ${getUptime()}`,
    `┃  🕒 TIME: ${getTime()}`,
    `┃  📚 MENU ENTRIES: ${TOTAL_COMMANDS}`,
    "┃",
    "╰━━━━━━━━━━━━━━━━━━━━━━╯",
    "",
    "✨ Welcome to SHAHZAD MD",
    "📌 ہر کمانڈ الگ لائن پر لکھی گئی ہے۔",
    "👇 مکمل کمانڈ لسٹ نیچے دیکھیں۔"
  ].join("\n");
}

function buildCommandList(context = {}) {
  const prefix = context.prefix || config.prefix || config.PREFIX || process.env.PREFIX || ".";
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

  const channelUrl = config.channelUrl || config.CHANNEL_URL || process.env.CHANNEL_URL || "";

  return [
    "✨ SHAHZAD MD — COMPLETE MENU ✨",
    "",
    ...sections,
    "",
    "╭━━━〔 📢 OFFICIAL CHANNEL 〕━━━╮",
    channelUrl
      ? `┃  ${channelUrl}`
      : "┃  Official channel link not configured",
    "╰━━━━━━━━━━━━━━━━━━━━━━╯",
    "",
    `👑 ${config.ownerName || config.OWNER_NAME || process.env.OWNER_NAME || "SHAHZAD JAKHMI"}`,
    "✨ THANK YOU FOR USING SHAHZAD MD ✨"
  ].join("\n\n");
}

async function sendTextSafe(sock, chat, reply, msg, text) {
  if (sock && chat) {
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

async function menuCommand(context = {}) {
  const sock = context.sock;
  const chat = context.chat || context.jid;
  const reply = context.reply;
  const msg = context.msg;

  const header = buildHeader(context);
  const commandList = buildCommandList(context);
  const localImage = resolveMenuImage();

  if (sock && chat) {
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

  const readMore = "\u200e".repeat(4001);
  const hiddenMenu = `${readMore}\n\n${commandList}`;

  await sendTextSafe(sock, chat, reply, msg, hiddenMenu);
  return true;
}

async function execute(sock, msg, ctx = {}) {
  return menuCommand({
    ...ctx,
    sock: sock || ctx.sock,
    msg: msg || ctx.msg,
    chat: ctx.chat || ctx.jid || msg?.key?.remoteJid
  });
}

module.exports = {
  name: "menu",
  aliases: ["m", "help"],
  category: "owner",
  description: "Show full SHAHZAD MD command menu",
  execute,
  run: execute
};
