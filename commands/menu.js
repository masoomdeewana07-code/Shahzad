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

module.exports = {
  name: "menu",
  aliases: ["m", "help", "list"],
  category: "general",
  description: "Show clean line-by-line bot commands menu with live botControl support",

  async execute(sock, msg, ctx = {}) {
    const jid = ctx?.jid || msg?.key?.remoteJid;
    if (!jid) return;

    const prefix = ctx?.prefix || config.prefix || ".";
    const botName = config.botName || "SHAHZAD MD";
    const store = getControlStoreSafe();
    const mode = String(store?.mode || ctx?.mode || config.botMode || "public").toUpperCase();

    const defaultHeader =
      `╔════════════════════╗\n` +
      `║   *${botName}*\n` +
      `╠════════════════════╣\n` +
      `║ • *Prefix:* ${prefix}\n` +
      `║ • *Mode:* ${mode}\n` +
      `║ • *Status:* Online ✅\n` +
      `╚════════════════════╝\n\n` +
      `👇 *ساری کمانڈز دیکھنے کے لیے Read More دبائیں*`;

    const header =
      typeof store?.menuHeader === "string" && store.menuHeader.trim()
        ? store.menuHeader.trim()
        : defaultHeader;

    const footer =
      typeof store?.menuFooter === "string" && store.menuFooter.trim()
        ? store.menuFooter.trim()
        : `_Powered by ${botName}_`;

    const sections = [
      {
        title: "📜 MENU & INFO",
        cmds: [
          `${prefix}menu`,
          `${prefix}owner`,
          `${prefix}love`,
          `${prefix}me`,
          `${prefix}ping`,
          `${prefix}speed`,
          `${prefix}status`,
          `${prefix}alive`
        ]
      },
      {
        title: "🛠️ OWNER & LIVE CONTROL",
        cmds: [
          `${prefix}ctrl`,
          `${prefix}repair`
        ]
      },
      {
        title: "🎨 STICKERS & CONVERTER",
        cmds: [
          `${prefix}sticker`,
          `${prefix}s`,
          `${prefix}ssticker`,
          `${prefix}tomp3`,
          `${prefix}audioconvert`
        ]
      },
      {
        title: "🔓 VIEW ONCE",
        cmds: [
          `${prefix}vv`
        ]
      },
      {
        title: "🎵 AUDIO, VIDEO & MOVIES",
        cmds: [
          `${prefix}play`,
          `${prefix}video`,
          `${prefix}movie`
        ]
      },
      {
        title: "🔎 SEARCH & SOCIAL",
        cmds: [
          `${prefix}yts`,
          `${prefix}tiktok`,
          `${prefix}ig`,
          `${prefix}fb`,
          `${prefix}tts`,
          `${prefix}photo`
        ]
      },
      {
        title: "⚙️ MODE & REACT",
        cmds: [
          `${prefix}mode`,
          `${prefix}public`,
          `${prefix}private`,
          `${prefix}react`
        ]
      },
      {
        title: "🧮 EXTRA UTILITY",
        cmds: [
          `${prefix}calc`,
          `${prefix}coin`,
          `${prefix}dice`,
          `${prefix}time`
        ]
      }
    ];

    const bodyLines = [""];
    for (const sec of sections) {
      bodyLines.push(sec.title);
      for (const cmd of sec.cmds) {
        bodyLines.push(`• ${cmd}`);
      }
      bodyLines.push("");
    }
    bodyLines.push(footer);

    const menuText = `${header}${READ_MORE}${bodyLines.join("\n")}`;

    await sock.sendMessage(jid, { text: menuText }, { quoted: msg });

    if (typeof sendVoicePayload === "function") {
      await sendVoicePayload(sock, jid, "menu", msg).catch(() => {});
    }
  }
};
