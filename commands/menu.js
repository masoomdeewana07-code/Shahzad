const fs = require("fs");
const path = require("path");
const config = require("../config");

let voiceHelper = null;

try {
  voiceHelper = require("../lib/voiceHelper");

  console.log("[MENU VOICE CHECK]", {
    path: require.resolve("../lib/voiceHelper"),
    sendVoicePayload:
      typeof voiceHelper.sendVoicePayload,
    sendVoiceSafe:
      typeof voiceHelper.sendVoiceSafe
  });
} catch (error) {
  console.error(
    "[MENU VOICE LOAD ERROR]",
    error?.message || error
  );
}

let botControl = null;

try {
  botControl = require("../lib/botControl");
} catch (error) {
  console.error(
    "[MENU CONTROL LOAD ERROR]",
    error?.message || error
  );
}

const READ_MORE = "\u200e".repeat(4001);

const DEFAULT_DP_URL =
  "https://raw.githubusercontent.com/s21408590-spec/Zakhmi-MD/refs/heads/main/design_02_panel_2.png";

const DEFAULT_CHANNEL_URL =
  "https://whatsapp.com/channel/0029Vb9kgmeId7nQ2BCcte22";

const DEFAULT_CHANNEL_JID =
  "120363412390960714@newsletter";

const DEFAULT_CHANNEL_NAME =
  "SHAHZAD ZAKHMI";

const MAGIC_COMMANDS = [
  "magic",
  "spell",
  "darkmagic",
  "wizard"
];

function getChannelUrl() {
  return (
    process.env.CHANNEL_URL ||
    config.channelUrl ||
    DEFAULT_CHANNEL_URL
  );
}

function getChannelJid() {
  return (
    process.env.CHANNEL_JID ||
    config.channelJid ||
    DEFAULT_CHANNEL_JID
  );
}

function getChannelName() {
  return (
    process.env.CHANNEL_NAME ||
    config.channelName ||
    DEFAULT_CHANNEL_NAME
  );
}

function getNewsletterContextInfo() {
  const configuredPostId = Number(
    process.env.CHANNEL_POST_ID ||
    config.channelPostId ||
    1
  );

  const serverMessageId =
    Number.isSafeInteger(configuredPostId) &&
    configuredPostId > 0
      ? configuredPostId
      : 1;

  return {
    forwardingScore: 3,
    isForwarded: true,

    forwardedNewsletterMessageInfo: {
      newsletterJid: getChannelJid(),
      serverMessageId,
      newsletterName: getChannelName()
    }
  };
}

function getControlStoreSafe() {
  try {
    return (
      botControl?.ensureControlStore?.() ||
      null
    );
  } catch (error) {
    console.error(
      "[MENU CONTROL ERROR]",
      error
    );

    return null;
  }
}

function getDynamicCommandCount(ctx = {}) {
  const reg = ctx.registry;

  if (reg?.commands instanceof Map) {
    return {
      primary: reg.commands.size,
      aliases:
        reg.aliases instanceof Map
          ? reg.aliases.size
          : 0
    };
  }

  const map =
    ctx.commands ||
    ctx.commandMap ||
    (reg instanceof Map ? reg : null);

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

function formatUptimeShort(
  sec = process.uptime()
) {
  const s = Math.max(
    0,
    Math.floor(Number(sec) || 0)
  );

  return (
    `${Math.floor(s / 3600)}h ` +
    `${Math.floor((s % 3600) / 60)}m ` +
    `${s % 60}s`
  );
}

function getRegistryMap(registry) {
  if (registry instanceof Map) {
    return registry;
  }

  if (registry?.commands instanceof Map) {
    return registry.commands;
  }

  return null;
}

function isCommandAvailable(registry, name) {
  if (!registry) return true;

  const key = String(name || "")
    .toLowerCase();

  if (
    registry.commands instanceof Map &&
    registry.commands.has(key)
  ) {
    return true;
  }

  if (
    registry.aliases instanceof Map &&
    registry.aliases.has(key)
  ) {
    return true;
  }

  if (
    registry.lookup instanceof Map &&
    registry.lookup.has(key)
  ) {
    return true;
  }

  if (
    registry instanceof Map &&
    registry.has(key)
  ) {
    return true;
  }

  return false;
}

function buildSections(prefix, registry) {
  const sections = [
    {
      title: "📜 MENU & INFO",
      cmds: [
        "menu",
        "owner",
        "love",
        "me",
        "alive",
        "ping",
        "speed",
        "status"
      ]
    },
    {
      title: "🔐 ACCOUNT & VOICE TOOLS",
      cmds: [
        "pair",
        "jid",
        "dp",
        "addvoice",
        "delvoice",
        "listvoice",
        "me",
        "tts"
      ]
    },
    {
      title: "🛠️ OWNER & LIVE CONTROL",
      cmds: [
        "ctrl",
        "repair",
        "bigbroadcast",
        "restart",
        "setprefix",
        "setname"
      ]
    },
    {
      title: "🎨 STICKERS & CONVERTER",
      cmds: [
        "sticker",
        "s",
        "ssticker",
        "tomp3",
        "audioconvert",
        "take",
        "steal",
        "circle",
        "round",
        "crop",
        "blur",
        "emojimix",
        "tovideo"
      ]
    },
    {
      title: "🔓 VIEW ONCE",
      cmds: ["vv"]
    },
    {
      title: "🎵 AUDIO, VIDEO & MOVIES",
      cmds: [
        "play",
        "video",
        "movie",
        "yts"
      ]
    },
    {
      title: "🔎 SEARCH & SOCIAL",
      cmds: [
        "yts",
        "tiktok",
        "ig",
        "fb",
        "tts",
        "photo",
        "wiki",
        "define",
        "weather",
        "translate",
        "qr",
        "github"
      ]
    },
    {
      title: "⚙️ MODE & REACT",
      cmds: [
        "mode",
        "public",
        "private",
        "react",
        "autoreact",
        "chatbot"
      ]
    },
    {
      title: "👢 KICK & TAG SUITE",
      cmds: [
        "k",
        "kick",
        "kickwarn",
        "ghostkick",
        "kickall",
        "kicknonadmins",
        "kickbots",
        "tagall",
        "tagallnum",
        "listall",
        "admins"
      ]
    },
    {
      title: "⛔ BAN & GUARD SUITE",
      cmds: [
        "ban",
        "unban",
        "banlist",
        "clearbans",
        "checkban",
        "gban",
        "globalban",
        "unglobalban",
        "gbanlist",
        "bangroup",
        "ungroup",
        "bannedgroups"
      ]
    },
    {
      title: "➕ ADD & QUEUE SUITE",
      cmds: [
        "add",
        "autoadd",
        "addqueue",
        "runadd",
        "clearaddqueue"
      ]
    },
    {
      title: "👥 GROUP MANAGEMENT",
      cmds: [
        "link",
        "warn",
        "unwarn",
        "warns",
        "promote",
        "demote",
        "open",
        "close",
        "glink",
        "revoke",
        "hidetag",
        "report",
        "welcome",
        "goodbye",
        "setdesc",
        "setsubject",
        "tagadmin"
      ]
    },
    {
      title: "🎭 FUN & VIBES",
      cmds: [
        "quote",
        "fact",
        "joke",
        "shayari",
        "roast",
        "ship",
        "rate",
        "truth",
        "dare",
        "8ball",
        "hack",
        "emoji"
      ]
    },
    {
      title: "🧰 TEXT & FREE TOOLS",
      cmds: [
        "calc",
        "coin",
        "dice",
        "time",
        "reverse",
        "upper",
        "lower",
        "count",
        "encode",
        "decode",
        "uuid",
        "password",
        "shorturl"
      ]
    },
    {
      title: "🩺 TECH & DIAGNOSTICS",
      cmds: [
        "sysinfo",
        "envcheck",
        "apicheck",
        "ffmpegcheck",
        "audiocheck",
        "cmdlist",
        "gc"
      ]
    },
    {
      title: "🪄 MAGIC & DARK WORLD",
      cmds: MAGIC_COMMANDS
    }
  ];

  const listed = new Set(
    sections.flatMap((section) =>
      section.cmds.map((command) =>
        String(command).toLowerCase()
      )
    )
  );

  const registryMap =
    getRegistryMap(registry);

  if (registryMap) {
    const missing = [
      ...registryMap.keys()
    ]
      .map((name) =>
        String(name).toLowerCase()
      )
      .filter(
        (name) =>
          name && !listed.has(name)
      )
      .sort();

    if (missing.length) {
      sections.push({
        title: "🧩 OTHER AVAILABLE COMMANDS",
        cmds: missing
      });
    }
  }

  const seen = new Set();

  return sections
    .map((section) => ({
      title: section.title,

      cmds: section.cmds
        .map((command) =>
          String(command)
            .trim()
            .toLowerCase()
        )
        .filter((command) => {
          if (!command || seen.has(command)) {
            return false;
          }

          if (
            !isCommandAvailable(
              registry,
              command
            )
          ) {
            return false;
          }

          seen.add(command);
          return true;
        })
        .map((command) =>
          `${prefix}${command}`
        )
    }))
    .filter(
      (section) =>
        section.cmds.length > 0
    );
}

function getLocalMenuImage() {
  const candidates = [
    path.resolve(__dirname, "../design_02_panel_2.png"),
    path.resolve(__dirname, "../assets/design_02_panel_2.png"),
    path.resolve(__dirname, "../assets/images/design_02_panel_2.png"),
    path.resolve(__dirname, "../web/public/design_02_panel_2.png")
  ];

  for (const file of candidates) {
    try {
      if (
        fs.existsSync(file) &&
        fs.statSync(file).isFile()
      ) {
        return fs.readFileSync(file);
      }
    } catch (error) {
      console.error(
        "[MENU DP READ ERROR]",
        error?.message || error
      );
    }
  }

  return null;
}

function getVoiceFile(category) {
  const ownerFile =
    category === "owner"
      ? "AUD-20261212-WA0051.mp3"
      : "AUD-20261212-WA0052.mp3";

  const candidates = [
    path.resolve(__dirname, "../assets/audio", ownerFile),
    path.resolve(__dirname, "../assets/audio", category, ownerFile),
    path.resolve(__dirname, "media/me", ownerFile),
    path.resolve(__dirname, "media", ownerFile),
    path.resolve(__dirname, "../media", ownerFile),
    path.resolve(__dirname, "../media/audio", ownerFile),
    path.resolve(__dirname, "../audio", ownerFile)
  ];

  for (const file of candidates) {
    try {
      if (
        fs.existsSync(file) &&
        fs.statSync(file).isFile()
      ) {
        return file;
      }
    } catch (_) {}
  }

  return null;
}

async function sendMenuVoice(
  sock,
  jid,
  msg
) {
  if (
    typeof voiceHelper?.sendVoicePayload ===
    "function"
  ) {
    try {
      await voiceHelper.sendVoicePayload(
        sock,
        jid,
        "menu",
        msg
      );

      return true;
    } catch (error) {
      console.error(
        "[MENU VOICE HELPER ERROR]",
        error?.message || error
      );
    }
  }

  if (
    typeof voiceHelper?.getPoolForCategory ===
    "function" &&
    typeof voiceHelper?.sendVoiceSafe ===
    "function"
  ) {
    try {
      const pool =
        voiceHelper.getPoolForCategory("menu");

      const voice =
        typeof voiceHelper.pickRandomItem ===
        "function"
          ? voiceHelper.pickRandomItem(pool)
          : Array.isArray(pool)
            ? pool[0]
            : pool;

      if (voice) {
        await voiceHelper.sendVoiceSafe(
          sock,
          jid,
          msg,
          voice,
          { ptt: true }
        );

        return true;
      }
    } catch (error) {
      console.error(
        "[MENU VOICE SAFE ERROR]",
        error?.message || error
      );
    }
  }

  const file = getVoiceFile("menu");

  if (!file) {
    console.error(
      "[MENU VOICE] Menu voice file not found."
    );

    return false;
  }

  try {
    await sock.sendMessage(
      jid,
      {
        audio: fs.readFileSync(file),
        mimetype: "audio/mpeg",
        ptt: false
      },
      msg ? { quoted: msg } : undefined
    );

    return true;
  } catch (error) {
    console.error(
      "[MENU VOICE SEND ERROR]",
      error?.message || error
    );

    return false;
  }
}

module.exports = {
  name: "menu",
  aliases: ["m", "help", "list"],
  category: "general",
  description: "Show SHAHZAD MD command menu",

  async execute(sock, msg, ctx = {}) {
    const jid =
      ctx.jid ||
      msg?.key?.remoteJid;

    if (!jid) return;

    const prefix =
      ctx.prefix ||
      config.prefix ||
      ".";

    const botName =
      config.botName ||
      "SHAHZAD MD";

    const store =
      getControlStoreSafe();

    const mode = String(
      store?.mode ||
      ctx.mode ||
      config.botMode ||
      "public"
    ).toUpperCase();

    const uptime =
      formatUptimeShort();

    const counts =
      getDynamicCommandCount(ctx);

    const channelUrl =
      getChannelUrl();

    const channelJid =
      getChannelJid();

    const dpUrl =
      process.env.MENU_DP_URL ||
      config.menuImageUrl ||
      DEFAULT_DP_URL;

    const registry =
      ctx.registry ||
      ctx.commands ||
      ctx.commandMap;

    const sections =
      buildSections(prefix, registry);

    const totalListed =
      sections.reduce(
        (sum, section) =>
          sum + section.cmds.length,
        0
      );

    const loadedText =
      counts.primary === null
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
        bodyLines.push(
          `│ ${command}`
        );
      }

      bodyLines.push("");
    }

    bodyLines.push(
      "━━━━━━━━━━━━━━━━━━━━━━━━",
      "🪄 *SHAHZAD MD MAGIC WORLD*",
      "✨ Explore the magic commands.",
      "",
      "📢 *OFFICIAL WHATSAPP CHANNEL*",
      `Channel JID: ${channelJid}`,
      `Channel Link: ${channelUrl}`,
      "",
      `🌐 Powered by ${botName}`,
      "━━━━━━━━━━━━━━━━━━━━━━━━"
    );

    const menuText =
      header +
      READ_MORE +
      "\n" +
      bodyLines.join("\n");

    const newsletterContext =
      getNewsletterContextInfo();

    const localImage =
      getLocalMenuImage();

    const imageContent =
      localImage
        ? localImage
        : dpUrl
          ? { url: dpUrl }
          : null;

    let sentMenu = false;

    if (imageContent) {
      try {
        await sock.sendMessage(
          jid,
          {
            image: imageContent,
            mimetype: "image/png",
            caption: menuText,
            contextInfo: newsletterContext
          },
          msg ? { quoted: msg } : undefined
        );

        sentMenu = true;
      } catch (error) {
        console.error(
          "[MENU IMAGE ERROR]",
          error?.message || error
        );
      }
    }

    if (!sentMenu) {
      try {
        await sock.sendMessage(
          jid,
          {
            text: menuText,
            contextInfo: newsletterContext
          },
          msg ? { quoted: msg } : undefined
        );

        sentMenu = true;
      } catch (error) {
        console.error(
          "[MENU TEXT ERROR]",
          error?.message || error
        );
      }
    }

    if (!sentMenu) {
      return;
    }

    /*
     * Separate URL message:
     * this makes the channel address independently clickable.
     */
    try {
      await sock.sendMessage(
        jid,
        {
          text: [
            "📢 *FOLLOW OUR OFFICIAL WHATSAPP CHANNEL*",
            channelUrl
          ].join("\n")
        },
        msg ? { quoted: msg } : undefined
      );
    } catch (error) {
      console.error(
        "[MENU CHANNEL LINK ERROR]",
        error?.message || error
      );
    }

    /*
     * Preserve the existing menu voice attachment.
     */
    await sendMenuVoice(
      sock,
      jid,
      msg
    );
  }
};
