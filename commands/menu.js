const config = require("../config");
let sendVoicePayload = null;
try {
  ({ sendVoicePayload } = require("../lib/voiceHelper"));
} catch (_) {
  sendVoicePayload = null;
}

// WhatsApp Read More trick (commands stay hidden behind "Read more")
const READ_MORE = "\u200b".repeat(4001);

module.exports = {
  name: "menu",
  aliases: ["m", "help", "list"],
  category: "general",
  description: "Show full A-Z bot commands menu hidden inside Read More",

  async execute(sock, msg, ctx = {}) {
    const jid = ctx?.jid || msg?.key?.remoteJid;
    if (!jid) return;

    const prefix = ctx?.prefix || config.prefix || ".";
    const botName = config.botName || "SHAHZAD MD";
    const mode = String(ctx?.mode || config.botMode || "public").toUpperCase();

    const header =
      `╔════════════════════╗\n` +
      `║   *${botName}*\n` +
      `╠════════════════════╣\n` +
      `║ • *Prefix:* ${prefix}\n` +
      `║ • *Mode:* ${mode}\n` +
      `║ • *Status:* Online ✅\n` +
      `╚════════════════════╝\n\n` +
      `👇 *ساری کمانڈز دیکھنے کے لیے Read More دبائیں*`;

    const allCommands =
      `\n\n📜 *MENU & INFO*\n` +
      `• ${prefix}menu / ${prefix}m / ${prefix}help / ${prefix}list\n` +
      `• ${prefix}owner / ${prefix}admin / ${prefix}creator\n` +
      `• ${prefix}love / ${prefix}lo\n` +
      `• ${prefix}me / ${prefix}voice / ${prefix}myvoice\n` +
      `• ${prefix}ping / ${prefix}speed / ${prefix}status / ${prefix}alive\n\n` +

      `🎨 *STICKERS & CONVERTER*\n` +
      `• ${prefix}sticker / ${prefix}s / ${prefix}simage\n` +
      `• ${prefix}stickervideo / ${prefix}sv\n` +
      `• ${prefix}ssticker / ${prefix}soundsticker / ${prefix}sound sticker\n` +
      `• ${prefix}audio sticker / ${prefix}speaker / ${prefix}as / ${prefix}ss\n` +
      `• ${prefix}tomp3 / ${prefix}mp3 / ${prefix}toaudio / ${prefix}videoaudio\n` +
      `• ${prefix}audioconvert / ${prefix}aconv / ${prefix}audiosticker\n\n` +

      `🔓 *VIEW ONCE*\n` +
      `• ${prefix}vv / ${prefix}viewonce / ${prefix}rvo / ${prefix}open\n\n` +

      `🎵 *AUDIO, VIDEO & MOVIES*\n` +
      `• ${prefix}play / ${prefix}playaudio / ${prefix}song / ${prefix}audio\n` +
      `• ${prefix}play audio song <نام>\n` +
      `• ${prefix}play video song <نام>\n` +
      `• ${prefix}video / ${prefix}playvideo / ${prefix}ytmp4\n` +
      `• ${prefix}movie / ${prefix}film <مووی کا نام>\n\n` +

      `🔎 *SEARCH & SOCIAL*\n` +
      `• ${prefix}yts / ${prefix}ytsearch / ${prefix}searchyt / ${prefix}yt\n` +
      `• ${prefix}tiktok / ${prefix}tt\n` +
      `• ${prefix}ig / ${prefix}insta\n` +
      `• ${prefix}fb\n` +
      `• ${prefix}tts\n` +
      `• ${prefix}photo / ${prefix}img / ${prefix}dp\n\n` +

      `⚙️ *MODE & REACT*\n` +
      `• ${prefix}mode / ${prefix}public / ${prefix}private\n` +
      `• ${prefix}react / ${prefix}autoreact / ${prefix}rx\n\n` +

      `🧮 *EXTRA UTILITY*\n` +
      `• ${prefix}calc\n` +
      `• ${prefix}coin\n` +
      `• ${prefix}dice\n` +
      `• ${prefix}time\n\n` +
      `_Powered by ${botName}_`;

    const menuText = `${header}${READ_MORE}${allCommands}`;

    await sock.sendMessage(jid, { text: menuText }, { quoted: msg });

    if (typeof sendVoicePayload === "function") {
      await sendVoicePayload(sock, jid, "menu", msg).catch(() => {});
    }
  }
};
