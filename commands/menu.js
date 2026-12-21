const config = require("../config");

let sendVoicePayload = null;
try {
  ({ sendVoicePayload } = require("../lib/voiceHelper"));
} catch (_) {
  sendVoicePayload = null;
}

let botControl = null;
try {
  botControl = require("../lib/botControl");
} catch (_) {
  botControl = null;
}

// WhatsApp Read More trick (commands stay hidden behind "Read more")
const READ_MORE = "\u200b".repeat(4001);

const DEFAULT_DP_URL =
  "https://raw.githubusercontent.com/masoomdeewana07-code/Shahzad/refs/heads/master/design_02_panel_2.png";

const DEFAULT_CHANNEL_URL = "https://whatsapp.com/channel/0029Vb9kgmeld7nQ2BCcte22";

function getControlStoreSafe() {
  if (!botControl || typeof botControl.ensureControlStore !== "function") {
    return null;
  }
  try {
    return botControl.ensureControlStore();
  } catch (_) {
    return null;
  }
}

function getDynamicCommandCount(ctx = {}) {
  const reg = ctx?.registry;
  if (reg?.commands instanceof Map) {
    return {
      primary: reg.commands.size,
      aliases: reg.aliases instanceof Map ? reg.aliases.size : 0
    };
  }
  const map = ctx?.commands || ctx?.commandMap;
  if (map instanceof Map) {
    return { primary: map.size, aliases: 0 };
  }
  return { primary: 0, aliases: 0 };
}

function formatUptimeShort(sec = process.uptime()) {
  const s = Math.max(0, Math.floor(Number(sec) || 0));
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const r = s % 60;
  return `${h}h ${m}m ${r}s`;
}

function buildSections(prefix) {
  return [
    {
      title: "📜 MENU & INFO",
      cmds: [
        "menu", "owner", "love", "me", "alive", "ping", "speed", "status"
      ]
    },
    {
      title: "🛠️ OWNER & LIVE CONTROL",
      cmds: [
        "ctrl", "repair", "bigbroadcast", "restart", "setprefix", "setname"
      ]
    },
    {
      title: "🎨 STICKERS & CONVERTER",
      cmds: [
        "sticker", "s", "ssticker", "tomp3", "audioconvert",
        "take", "steal", "circle", "round", "crop", "blur", "emojimix", "tovideo"
      ]
    },
    {
      title: "🔓 VIEW ONCE",
      cmds: [
        "vv", "viewonce", "rvo", "antivv"
      ]
    },
    {
      title: "🎵 AUDIO, VIDEO & MOVIES",
      cmds: [
        "play", "video", "movie", "lyrics", "yta", "ytv"
      ]
    },
    {
      title: "🔎 SEARCH & SOCIAL",
      cmds: [
        "yts", "tiktok", "ig", "fb", "tts", "photo",
        "wiki", "define", "weather", "translate", "qr", "github"
      ]
    },
    {
      title: "⚙️ MODE & REACT",
      cmds: [
        "mode", "public", "private", "react", "autoreact", "chatbot"
      ]
    },
    {
      title: "👢 KICK & TAG SUITE",
      cmds: [
        "k", "kick", "kickwarn", "ghostkick", "kickall",
        "kicknonadmins", "kickbots", "tagall", "tagallnum", "listall", "admins"
      ]
    },
    {
      title: "⛔ BAN & GUARD SUITE",
      cmds: [
        "ban", "unban", "banlist", "clearbans", "checkban",
        "gban", "globalban", "unglobalban", "gbanlist", "bangroup", "ungroup", "bannedgroups"
      ]
    },
    {
      title: "➕ ADD & QUEUE SUITE",
      cmds: [
        "add", "autoadd", "addqueue", "runadd", "clearaddqueue"
      ]
    },
    {
      title: "👥 GROUP MANAGEMENT",
      cmds: [
        "antilink", "warn", "unwarn", "warns", "promote", "demote",
        "open", "close", "glink", "revoke", "hidetag", "report",
        "welcome", "goodbye", "setdesc", "setsubject", "tagadmin"
      ]
    },
    {
      title: "🎭 FUN & VIBES",
      cmds: [
        "quote", "fact", "joke", "shayari", "roast", "ship",
        "rate", "truth", "dare", "8ball", "hack", "emoji"
      ]
    },
    {
      title: "🧰 TEXT & FREE TOOLS",
      cmds: [
        "calc", "coin", "dice", "time", "reverse", "upper",
        "lower", "count", "encode", "decode", "uuid", "password", "shorturl"
      ]
    },
    {
      title: "🩺 TECH & DIAGNOSTICS",
      cmds: [
        "sysinfo", "envcheck", "apicheck", "ffmpegcheck", "audiocheck", "cmdlist", "gc"
      ]
    }
  ].map((sec) => ({
    title: sec.title,
    cmds: sec.cmds.map((c) => `${prefix}${c}`)
  }));
}

module.exports = {
  name: "menu",
  aliases: ["m", "help", "list"],
  category: "general",
  description: "Show bot commands menu with DP image and channel link at the bottom",

  async execute(sock, msg, ctx = {}) {
    const jid = ctx?.jid || msg?.key?.remoteJid;
    if (!jid) return;

    const prefix = ctx?.prefix || config.prefix || ".";
    const botName = config.botName || "SHAHZAD MD";
    const store = getControlStoreSafe();
    const mode = String(store?.mode || ctx?.mode || config.botMode || "public").toUpperCase();
    const uptime = formatUptimeShort(process.uptime());
    const counts = getDynamicCommandCount(ctx);

    const channelUrl = (process.env.CHANNEL_URL || config.channelUrl || DEFAULT_CHANNEL_URL).trim();
    const dpUrl = (process.env.MENU_DP_URL || config.menuDpUrl || DEFAULT_DP_URL).trim();

    const defaultHeader =
      `╔════════════════════╗\n` +
      `║   *${botName}*\n` +
      `╠════════════════════╣\n` +
      `║ • *Prefix:* ${prefix}\n` +
      `║ • *Mode:* ${mode}\n` +
      `║ • *Uptime:* ${uptime}\n` +
      `║ • *Status:* Online ✅\n` +
      `╚════════════════════╝\n\n` +
      `👇 *ساری کمانڈز دیکھنے کے لیے Read More دبائیں*`;

    const header =
      typeof store?.menuHeader === "string" && store.menuHeader.trim()
        ? store.menuHeader.trim()
        : defaultHeader;

    const footer =
      typeof store?.menuFooter === "string" && store.menuFooter.trim()
        ? `${store.menuFooter.trim()}\n📢 ${channelUrl}`
        : `📢 ${channelUrl}\n_Powered by ${botName}_`;

    const sections = buildSections(prefix);
    const totalListed = sections.reduce((sum, s) => sum + s.cmds.length, 0);

    const bodyLines = [
      `📊 *Loaded:* ${counts.primary || totalListed} primary | *Aliases:* ${counts.aliases} | *Listed:* ${totalListed}`,
      ""
    ];

    for (const sec of sections) {
      bodyLines.push(`${sec.title} (${sec.cmds.length})`);
      for (const cmd of sec.cmds) {
        bodyLines.push(`• ${cmd}`);
      }
      bodyLines.push("");
    }
    bodyLines.push(footer);

    const menuText = `${header}${READ_MORE}${bodyLines.join("\n")}`;

    let sentImage = false;
    if (dpUrl) {
      try {
        await sock.sendMessage(
          jid,
          { image: { url: dpUrl }, caption: menuText },
          { quoted: msg }
        );
        sentImage = true;
      } catch (_) {
        sentImage = false;
      }
    }

    if (!sentImage) {
      await sock.sendMessage(jid, { text: menuText }, { quoted: msg });
    }

    if (typeof sendVoicePayload === "function") {
      await sendVoicePayload(sock, jid, "menu", msg).catch(() => {});
    }
  }
};
