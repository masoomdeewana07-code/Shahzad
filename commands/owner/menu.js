const fs = require("fs");
const path = require("path");
const config = require("../config");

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

// Count the entries shown in the menu.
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
  try {
    return new Intl.DateTimeFormat("en-PK", {
      timeZone: config.TIMEZONE || "Asia/Karachi",
      hour: "2-digit",
      minute: "2-digit",
      second: "2-digit",
      hour12: true
    }).format(new Date());
  } catch {
    return new Date().toLocaleTimeString();
  }
}

function buildHeader(context = {}) {
  const prefix = context.prefix || config.PREFIX || ".";

  const mode = String(
    context.settings?.bot_mode ||
    config.DEFAULT_MODE ||
    "PUBLIC"
  ).toUpperCase();

  const botName = config.BOT_NAME || "SHAHZAD MD";
  const ownerName = config.OWNER_NAME || "SHAHZAD ZAKHMI 007";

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
  const prefix = context.prefix || config.PREFIX || ".";

  const sections = MENU_GROUPS.map(group => {
    const commands = group.commands.map(command => {
      return `┃  🔹 ${command.replace(/^\./, prefix)}`;
    });

    return [
      `╭━━━〔 ${group.title} 〕━━━╮`,
      ...commands,
      "╰━━━━━━━━━━━━━━━━━━━━━━╯"
    ].join("\n");
  });

  return [
    "✨ SHAHZAD MD — COMPLETE MENU ✨",
    "",
    ...sections,
    "",
    "╭━━━〔 📢 OFFICIAL CHANNEL 〕━━━╮",
    config.CHANNEL_URL
      ? `┃  ${config.CHANNEL_URL}`
      : "┃  Official channel link not configured",
    "╰━━━━━━━━━━━━━━━━━━━━━━╯",
    "",
    "👑 SHAHZAD ZAKHMI 007",
    "✨ THANK YOU FOR USING SHAHZAD MD ✨"
  ].join("\n\n");
}

async function menuCommand(context = {}) {
  const {
    sock,
    chat,
    reply,
    msg
  } = context;

  const header = buildHeader(context);
  const commandList = buildCommandList(context);

  // Existing menu image in project root.
  const menuImage = path.join(
    __dirname,
    "../../design_02_panel_2.png"
  );

  // Send image and short introduction first.
  if (sock && chat && fs.existsSync(menuImage)) {
    try {
      await sock.sendMessage(
        chat,
        {
          image: fs.readFileSync(menuImage),
          mimetype: "image/png",
          caption: header
        },
        msg ? { quoted: msg } : undefined
      );
    } catch (error) {
      console.error(
        "[SHAHZAD MD MENU IMAGE ERROR]",
        error.message
      );

      await reply(header);
    }
  } else {
    await reply(header);
  }

  // WhatsApp Read More filler.
  // WhatsApp decides whether to collapse the message.
  const readMore = "\u200e".repeat(4001);

  const hiddenMenu =
    readMore +
    "\n\n" +
    commandList;

  // Send all commands separately from the image caption.
  if (sock && chat) {
    await sock.sendMessage(
      chat,
      { text: hiddenMenu },
      msg ? { quoted: msg } : undefined
    );
  } else {
    await reply(hiddenMenu);
  }

  return true;
}

module.exports = menuCommand;
