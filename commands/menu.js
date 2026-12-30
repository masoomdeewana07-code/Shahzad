const config = require("../config");

let sendVoicePayload = null;

try {
  const voiceHelper = require("../lib/voiceHelper");
  sendVoicePayload = voiceHelper.sendVoicePayload;

  console.log("[MENU VOICE CHECK]", {
    path: require.resolve("../lib/voiceHelper"),
    sendVoicePayload: typeof sendVoicePayload
  });
} catch (error) {
  console.error("[MENU VOICE LOAD ERROR]", error);
}

let botControl = null;

try {
  botControl = require("../lib/botControl");
} catch (error) {
  console.error("[MENU CONTROL LOAD ERROR]", error.message);
}

const READ_MORE = "\u200e".repeat(4001);

const DEFAULT_DP_URL =
  "https://raw.githubusercontent.com/s21408590-spec/Zakhmi-MD/refs/heads/main/design_02_panel_2.png";

const DEFAULT_CHANNEL_URL =
  "https://whatsapp.com/channel/0029Vb9kgmeId7nQ2BCcte22";

const MAGIC_COMMANDS = [
  "magic",
  "spell",
  "darkmagic",
  "wizard"
];

function getControlStoreSafe() {
  try {
    return botControl?.ensureControlStore?.() || null;
  } catch (error) {
    console.error("[MENU CONTROL ERROR]", error);
    return null;
  }
}

function getDynamicCommandCount(ctx = {}) {
  const reg = ctx.registry;

  if (reg?.commands instanceof Map) {
    return {
      primary: reg.commands.size,
      aliases: reg.aliases instanceof Map
        ? reg.aliases.size
        : 0
    };
  }

  const map = ctx.commands || ctx.commandMap;

  if (map instanceof Map) {
    return {
      primary: map.size,
      aliases: 0
    };
  }

  return {
    primary: null,
    aliases: null
  };
}

function formatUptimeShort(sec = process.uptime()) {
  const s = Math.max(0, Math.floor(Number(sec) || 0));

  return `${Math.floor(s / 3600)}h ${Math.floor((s % 3600) / 60)}m ${s % 60}s`;
}

function isCommandAvailable(registry, name) {
  if (!registry) return true;
  const key = String(name || "").toLowerCase();
  if (registry.commands instanceof Map && registry.commands.has(key)) return true;
  if (registry.aliases instanceof Map && registry.aliases.has(key)) return true;
  if (registry.lookup instanceof Map && registry.lookup.has(key)) return true;
  if (registry instanceof Map && registry.has(key)) return true;
  return false;
}

function buildSections(prefix, registry) {
  const sections = [
    {
      title: "📜 MENU & INFO",
      cmds: [
        "menu", "owner", "love", "me",
        "alive", "ping", "speed", "status"
      ]
    },
    {
      title: "🔐 ACCOUNT & VOICE TOOLS",
      cmds: [
        "pair", "jid", "dp", "addvoice",
        "delvoice", "listvoice", "me", "tts"
      ]
    },
    {
      title: "🛠️ OWNER & LIVE CONTROL",
      cmds: [
        "ctrl", "repair", "bigbroadcast",
        "restart", "setprefix", "setname"
      ]
    },
    {
      title: "🎨 STICKERS & CONVERTER",
      cmds: [
        "sticker", "s", "ssticker", "tomp3",
        "audioconvert", "take", "steal",
        "circle", "round", "crop", "blur",
        "emojimix", "tovideo"
      ]
    },
    {
      title: "🔓 VIEW ONCE",
      cmds: ["vv"]
    },
    {
      title: "🎵 AUDIO, VIDEO & MOVIES",
      cmds: [
        "play", "video", "movie", "yts"
      ]
    },
    {
      title: "🔎 SEARCH & SOCIAL",
      cmds: [
        "yts", "tiktok", "ig", "fb",
        "tts", "photo", "wiki", "define",
        "weather", "translate", "qr", "github"
      ]
    },
    {
      title: "⚙️ MODE & REACT",
      cmds: [
        "mode", "public", "private",
        "react", "autoreact", "chatbot"
      ]
    },
    {
      title: "👢 KICK & TAG SUITE",
      cmds: [
        "k", "kick", "kickwarn", "ghostkick",
        "kickall", "kicknonadmins", "kickbots",
        "tagall", "tagallnum", "listall", "admins"
      ]
    },
    {
      title: "⛔ BAN & GUARD SUITE",
      cmds: [
        "ban", "unban", "banlist", "clearbans",
        "checkban", "gban", "globalban",
        "unglobalban", "gbanlist", "bangroup",
        "ungroup", "bannedgroups"
      ]
    },
    {
      title: "➕ ADD & QUEUE SUITE",
      cmds: [
        "add", "autoadd", "addqueue",
        "runadd", "clearaddqueue"
      ]
    },
    {
      title: "👥 GROUP MANAGEMENT",
      cmds: [
        "link", "warn", "unwarn", "warns",
        "promote", "demote", "open", "close",
        "glink", "revoke", "hidetag", "report",
        "welcome", "goodbye", "setdesc",
        "setsubject", "tagadmin"
      ]
    },
    {
      title: "🎭 FUN & VIBES",
      cmds: [
        "quote", "fact", "joke", "shayari",
        "roast", "ship", "rate", "truth",
        "dare", "8ball", "hack", "emoji"
      ]
    },
    {
      title: "🧰 TEXT & FREE TOOLS",
      cmds: [
        "calc", "coin", "dice", "time",
        "reverse", "upper", "lower", "count",
        "encode", "decode", "uuid", "password",
        "shorturl"
      ]
    },
    {
      title: "🩺 TECH & DIAGNOSTICS",
      cmds: [
        "sysinfo", "envcheck", "apicheck",
        "ffmpegcheck", "audiocheck", "cmdlist", "gc"
      ]
    },
    {
      title: "🪄 MAGIC & DARK WORLD",
      cmds: MAGIC_COMMANDS
    }
  ];

  const listed = new Set(
    sections.flatMap(section =>
      section.cmds.map(command => String(command).toLowerCase())
    )
  );
  const seen = new Set();

  if (registry?.commands instanceof Map) {
    const missing = [...registry.commands.keys()]
      .map(name => String(name).toLowerCase())
      .filter(name => name && !listed.has(name))
      .sort();

    if (missing.length) {
      sections.push({
        title: "🧩 OTHER AVAILABLE COMMANDS",
        cmds: missing
      });
    }
  }

  return sections.map(section => ({
    title: section.title,
    cmds: section.cmds
      .map(command => String(command).trim().toLowerCase())
      .filter(command => {
        if (!command || seen.has(command)) return false;
        if (!isCommandAvailable(registry, command)) return false;
        seen.add(command);
        return true;
      })
      .map(command => `${prefix}${command}`)
  })).filter(section => section.cmds.length > 0);
}

module.exports = {
  name: "menu",
  aliases: ["m", "help", "list"],
  category: "general",
  description: "Show SHAHZAD MD command menu",

  async execute(sock, msg, ctx = {}) {
    const jid = ctx.jid || msg?.key?.remoteJid;
    if (!jid) return;

    const prefix = ctx.prefix || config.prefix || ".";
    const botName = config.botName || "SHAHZAD MD";

    const store = getControlStoreSafe();

    const mode = String(
      store?.mode ||
      ctx.mode ||
      config.botMode ||
      "public"
    ).toUpperCase();

    const uptime = formatUptimeShort();
    const counts = getDynamicCommandCount(ctx);

    const channelUrl =
      process.env.CHANNEL_URL ||
      config.channelUrl ||
      DEFAULT_CHANNEL_URL;

    const dpUrl =
      process.env.MENU_DP_URL ||
      config.menuImageUrl ||
      DEFAULT_DP_URL;

    const sections = buildSections(
      prefix,
      ctx.registry || ctx.commands || ctx.commandMap
    );

    const totalListed = sections.reduce(
      (sum, section) => sum + section.cmds.length,
      0
    );

    const loadedText = counts.primary === null
      ? "Registry unavailable"
      : `${counts.primary} primary | ${counts.aliases} aliases`;

    const header =
      `╔════════════════════════════╗\n` +
      `║       ✨ *${botName}* ✨\n` +
      `╠════════════════════════════╣\n` +
      `║ • *Prefix:* ${prefix}\n` +
      `║ • *Mode:* ${mode}\n` +
      `║ • *Uptime:* ${uptime}\n` +
      `║ • *Status:* Online ✅\n` +
      `╚════════════════════════════╝\n\n` +
      `👇 *Press Read More to explore all commands.*\n`;

    const bodyLines = [
      `📊 *Loaded:* ${loadedText}`,
      `📋 *Listed:* ${totalListed} unique commands`,
      ""
    ];

    for (const section of sections) {
      bodyLines.push(
        `${section.title} (${section.cmds.length})`
      );

      for (const command of section.cmds) {
        bodyLines.push(`│ ${command}`);
      }

      bodyLines.push("");
    }

    bodyLines.push(
      "━━━━━━━━━━━━━━━━━━━━━━━━",
      "🪄 *SHAHZAD MD MAGIC WORLD*",
      "✨ Explore the magic commands.",
      "",
      "📢 *OFFICIAL WHATSAPP CHANNEL*",
      channelUrl,
      "",
      `🌐 Powered by ${botName}`,
      "━━━━━━━━━━━━━━━━━━━━━━━━"
    );

    const menuText =
      header + READ_MORE + "\n" + bodyLines.join("\n");

    let sentImage = false;

    if (dpUrl) {
      try {
        await sock.sendMessage(
          jid,
          {
            image: { url: dpUrl },
            caption: menuText
          },
          { quoted: msg }
        );

        sentImage = true;
      } catch (error) {
        console.error("[MENU IMAGE ERROR]", error);
      }
    }

    if (!sentImage) {
      await sock.sendMessage(
        jid,
        { text: menuText },
        { quoted: msg }
      );
    }

    try {
      await sock.sendMessage(
        jid,
        {
          text: "📢 Follow the official SHAHZAD MD WhatsApp channel.",
          footer: botName,
          templateButtons: [
            {
              index: 1,
              urlButton: {
                displayText: "OPEN OFFICIAL CHANNEL",
                url: channelUrl
              }
            }
          ]
        },
        { quoted: msg }
      );
    } catch (error) {
      console.error("[MENU CHANNEL BUTTON ERROR]", error?.message || error);
      await sock.sendMessage(
        jid,
        { text: `📢 Official Channel: ${channelUrl}` },
        { quoted: msg }
      ).catch(() => {});
    }

    if (typeof sendVoicePayload === "function") {
      try {
        const result = await sendVoicePayload(
          sock,
          jid,
          "menu",
          msg
        );

        if (!result) {
          console.error("[MENU VOICE] Voice was not sent.");
        }
      } catch (error) {
        console.error("[MENU VOICE ERROR]", error);
      }
    } else {
      console.error(
        "[MENU VOICE] sendVoicePayload is unavailable."
      );
    }
  }
};
