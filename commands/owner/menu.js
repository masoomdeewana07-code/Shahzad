const config = require("../../config");

const MENU_CATEGORIES = [
  {
    title: "MUSIC & VIDEO",
    commands: [
      "🎧 .play", "🎵 .song", "🎬 .playvideo", "📹 .video", "🎶 .ytmp3",
      "🎥 .ytmp4", "🔎 .ytsearch", "📱 .tiktok", "📸 .instagram", "📘 .facebook",
      "🐦 .twitter", "📌 .pinterest", "🟢 .spotify", "📜 .lyrics", "💿 .album",
      "📂 .playlist", "🔊 .audio", "🎞️ .mp4", "🎼 .mp3", "✂️ .trim",
      "🎬 .videotrim", "🗜️ .compress", "🔄 .convert", "🖼️ .thumbnail", "ℹ️ .mediainfo",
    ],
  },
  {
    title: "STICKER & AUDIO",
    commands: [
      "🏷️ .sticker", "✨ .s", "🖼️ .as", "🔁 .tosticker", "📋 .stickerinfo",
      "✍️ .take", "📥 .steal", "🖼️ .toimg", "🎞️ .attp", "🔤 .ttp",
      " emoji .emojimix", "⚪ .circle", "✂️ .crop", "🌫️ .blur", "🎭 .removebg",
      "📦 .stickerpack", "🔉 .soundsticker", "🎵 .audiosticker", "🎙️ .voicesticker", "🎧 .tomp3",
      "💥 .bass", "🕳️ .deep", "🤖 .robot", "⏪ .reverse", "🎚️ .pitch",
    ],
  },
  {
    title: "GROUP MANAGEMENT",
    commands: [
      "📢 .tagall", "👻 .hidetag", "🛡️ .tagadmin", "👤 .tag", "📍 .taghere",
      "👢 .kick", "⚡ .k", "🧹 .kickall", "➕ .add", "⬆️ .promote",
      "⬇️ .demote", "🔇 .mute", "🔊 .unmute", "📊 .groupinfo", "🔗 .grouplink",
      "✏️ .setgroupname", "🖼️ .setgrouppp", "📝 .setdesc", "👋 .welcome", "🙋 .goodbye",
      "🛡️ .antilink", "🟢 .antilinkon", "🔴 .antilinkoff", "❤️ .reacton", "🚫 .reactoff",
    ],
  },
  {
    title: "SECURITY & MODERATION",
    commands: [
      "⚙️ .antilinkmode", "⚠️ .warn", "📄 .warnings", "♻️ .resetwarn", "🔨 .ban",
      "✅ .unban", "🧱 .block", "🔓 .unblock", "🗑️ .delete", "🧽 .purge",
      "📌 .pin", "📍 .unpin", "🔒 .lock", "🔓 .unlock", "🤬 .antibadword",
      "➕ .badwordadd", "➖ .badworddel", "🛑 .antispam", "🌊 .antiflood", "🏷️ .antitag",
      "@ .antimention", "🖼️ .antisticker", "🎞️ .antimedia", "🚨 .antiraid", "👑 .adminonly",
    ],
  },
  {
    title: "REACTIONS & FUN",
    commands: [
      "😀 .react", "👍 .like", "❤️ .love", "🔥 .fire", "😂 .laugh",
      "😢 .sad", "😠 .angry", "😮 .wow", "👋 .slap", "🤗 .hug",
      "😘 .kiss", "🙌 .highfive", "💃 .dance", "🃏 .joke", "🤣 .meme",
      "💬 .quote", "truth .truth", "🎯 .dare", "💞 .ship", "💘 .lovecalc",
      "🔥 .roast", "🌟 .compliment", "🎱 .8ball", "🧠 .fact", "🧩 .riddle",
    ],
  },
  {
    title: "PROFILE & BOT INFORMATION",
    commands: [
      "🖼️ .dp", "🔍 .getdp", "🪪 .mydp", "🤖 .botdp", "👤 .profile",
      "🕵️ .whois", "📞 .number", "🆔 .jid", "👥 .groupmembers", "🛡️ .admins",
      "👑 .owner", "📣 .report", "📩 .request", "🏓 .ping", "💚 .alive",
      "⏱️ .runtime", "⏳ .uptime", "🚀 .speed", "📜 .menu", "❓ .help",
      "📚 .commands", "ℹ️ .info", "📖 .about", "🛟 .support", "📝 .feedback",
    ],
  },
  {
    title: "TOOLS & UTILITIES",
    commands: [
      "🧮 .calc", "🌦️ .weather", "🌐 .translate", "📖 .define", "📚 .wikipedia",
      "🔳 .qr", "📷 .readqr", "🔗 .shorturl", "🔭 .expandurl", "🔐 .password",
      "🖼️ .text2img", "👁️ .ocr", "🎤 .speech", "🗣️ .tts", "💱 .currency",
      "🕒 .time", "📅 .date", "⏰ .reminder", "📊 .poll", "🗳️ .vote",
      "🗓️ .schedule", "🗒️ .notes", "💾 .save", "➕ .quoteadd", "🗑️ .quotedel",
    ],
  },
  {
    title: "OWNER & SYSTEM",
    commands: [
      "🔧 .setprefix", "🏷️ .prefix", "✏️ .setname", "🧾 .setbio", "📡 .setstatus",
      "🖼️ .setpp", "👁️ .autoread", "🎙️ .autorecord", "⚡ .autoreact", "💖 .setreact",
      "💬 .autoreply", "👋 .setwelcome", "🙋 .setgoodbye", "🌍 .settimezone", "🗣️ .setlanguage",
      "🎛️ .setmode", "🌐 .public", "🔒 .private", "🕶️ .self", "👥 .groupmode",
      "👤 .usermode", "🗄️ .backup", "♻️ .restore", "📜 .logs", "🛑 .shutdown",
    ],
  },
];

function buildMenuText(totalCommands = 200) {
  const header = [
    "╔══════════════════════════╗",
    "⚡ SHAHZAD MD ⚡",
    "🔥 SHAHZAD JAKHMI 🔥",
    "╚══════════════════════════╝",
    `Bot: ${config.botName}`,
    `Owner: ${config.ownerName}`,
    `Contact: ${config.ownerContact}`,
    `Mode: ${config.mode.toUpperCase()}`,
    `Commands: ${totalCommands}`,
    "",
  ].join("\n");

  const blocks = MENU_CATEGORIES.map((cat) =>
    [
      "╔══════════════════════════╗",
      `📌 ${cat.title}`,
      "╚══════════════════════════╝",
      ...cat.commands,
      "",
    ].join("\n")
  );

  const footer = [
    `Channel: ${config.channelName}`,
    config.channelUrl,
  ].join("\n");

  return `${header}${blocks.join("\n")}${footer}`;
}

module.exports = {
  name: "menu",
  aliases: ["help", "commands"],
  category: "profile",
  async execute({ sock, msg, chatJid, commands }) {
    const total = commands?.size ? Math.max(commands.size, 200) : 200;
    const caption = buildMenuText(total);

    await sock.sendMessage(
      chatJid,
      {
        image: { url: config.menuImageUrl },
        caption,
      },
      { quoted: msg }
    );
  },
};
