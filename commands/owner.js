const fs = require("fs");
const path = require("path");
const config = require("../config");

const DEFAULT_OWNER_NAME =
  "SHAHZAD ZAKHMI";

const DEFAULT_OWNER_CONTACT =
  "03067293211";

const DEFAULT_CHANNEL_URL =
  "https://whatsapp.com/channel/0029Vb9kgmeId7nQ2BCcte22";

let voiceHelper = null;

try {
  voiceHelper = require("../lib/voiceHelper");

  console.log("[OWNER VOICE CHECK]", {
    path: require.resolve("../lib/voiceHelper"),
    getPoolForCategory:
      typeof voiceHelper.getPoolForCategory,
    pickRandomItem:
      typeof voiceHelper.pickRandomItem,
    sendVoiceSafe:
      typeof voiceHelper.sendVoiceSafe,
    sendVoicePayload:
      typeof voiceHelper.sendVoicePayload
  });
} catch (error) {
  console.error(
    "[OWNER VOICE LOAD ERROR]",
    error?.message || error
  );
}

function getOwnerName() {
  return (
    process.env.OWNER_NAME ||
    config.ownerName ||
    DEFAULT_OWNER_NAME
  );
}

function getOwnerContact() {
  return (
    process.env.OWNER_CONTACT ||
    config.ownerContact ||
    DEFAULT_OWNER_CONTACT
  );
}

function getBotName() {
  return (
    process.env.BOT_NAME ||
    config.botName ||
    "SHAHZAD MD"
  );
}

function getChannelUrl() {
  return (
    process.env.CHANNEL_URL ||
    config.channelUrl ||
    DEFAULT_CHANNEL_URL
  );
}

function getOwnerVoiceFile() {
  const filename =
    "AUD-20261212-WA0051.mp3";

  const candidates = [
    path.resolve(__dirname, "../assets/audio", filename),
    path.resolve(__dirname, "../assets/audio/owner", filename),
    path.resolve(__dirname, "media/me", filename),
    path.resolve(__dirname, "media", filename),
    path.resolve(__dirname, "../media", filename),
    path.resolve(__dirname, "../media/audio", filename),
    path.resolve(__dirname, "../audio", filename)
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

async function sendOwnerVoice(
  sock,
  jid,
  msg
) {
  /*
   * First try the project's voice pool helper.
   */
  if (
    typeof voiceHelper?.getPoolForCategory ===
    "function"
  ) {
    try {
      const pool =
        voiceHelper.getPoolForCategory("owner");

      const voice =
        typeof voiceHelper.pickRandomItem ===
        "function"
          ? voiceHelper.pickRandomItem(pool)
          : Array.isArray(pool)
            ? pool[0]
            : pool;

      if (
        voice &&
        typeof voiceHelper.sendVoiceSafe ===
        "function"
      ) {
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
        "[OWNER VOICE HELPER ERROR]",
        error?.message || error
      );
    }
  }

  /*
   * Support the alternate helper API if it exists.
   */
  if (
    typeof voiceHelper?.sendVoicePayload ===
    "function"
  ) {
    try {
      await voiceHelper.sendVoicePayload(
        sock,
        jid,
        "owner",
        msg
      );

      return true;
    } catch (error) {
      console.error(
        "[OWNER VOICE PAYLOAD ERROR]",
        error?.message || error
      );
    }
  }

  /*
   * Direct file fallback keeps the reserved Owner voice.
   */
  const file =
    getOwnerVoiceFile();

  if (!file) {
    console.error(
      "[OWNER VOICE] AUD-20261212-WA0051.mp3 was not found."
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
      "[OWNER VOICE SEND ERROR]",
      error?.message || error
    );

    return false;
  }
}

module.exports = {
  name: "owner",
  aliases: ["admin", "creator"],
  category: "general",
  description: "Show SHAHZAD MD owner information",

  async execute(sock, msg, ctx = {}) {
    const jid =
      ctx.jid ||
      msg?.key?.remoteJid;

    if (!jid) return;

    const ownerName =
      getOwnerName();

    const ownerContact =
      getOwnerContact();

    const botName =
      getBotName();

    const channelUrl =
      getChannelUrl();

    const ownerText = [
      "╭━━〔 👑 OWNER DETAILS 〕━━╮",
      "",
      `👑 Owner Name: *${ownerName}*`,
      `🤖 Bot Name: *${botName}*`,
      `📞 Support Contact: ${ownerContact}`,
      "",
      "📢 *OFFICIAL WHATSAPP CHANNEL*",
      channelUrl,
      "",
      "🌐 Powered by SHAHZAD MD",
      "╰━━━━━━━━━━━━━━━━━━━━╯"
    ].join("\n");

    try {
      await sock.sendMessage(
        jid,
        {
          text: ownerText
        },
        msg ? { quoted: msg } : undefined
      );
    } catch (error) {
      console.error(
        "[OWNER TEXT ERROR]",
        error?.message || error
      );

      return;
    }

    /*
     * Send the channel link separately so it is
     * independently clickable on WhatsApp.
     */
    try {
      await sock.sendMessage(
        jid,
        {
          text: [
            "📢 *FOLLOW SHAHZAD ZAKHMI OFFICIAL CHANNEL*",
            channelUrl
          ].join("\n")
        },
        msg ? { quoted: msg } : undefined
      );
    } catch (error) {
      console.error(
        "[OWNER CHANNEL LINK ERROR]",
        error?.message || error
      );
    }

    /*
     * Preserve the existing Owner voice attachment.
     */
    await sendOwnerVoice(
      sock,
      jid,
      msg
    );
  }
};
