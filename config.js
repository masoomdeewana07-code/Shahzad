require("dotenv").config();

const parseList = (value = "") =>
  value
    .split(",")
    .map((item) => item.replace(/\D/g, ""))
    .filter(Boolean);

const ownerNumbers = [
  ...new Set([
    ...parseList(process.env.OWNER_NUMBERS || "923067293211"),
    ...parseList((process.env.OWNER_JID || "").split("@")[0].split(":")[0])
  ])
];

module.exports = {
  botName: process.env.BOT_NAME || "SHAHZAD MD",
  ownerName: process.env.OWNER_NAME || "SHAHZAD JAKHMI",
  ownerContact: process.env.OWNER_CONTACT || "03067293211",
  botNumber: process.env.BOT_NUMBER || "923067293211",
  ownerNumbers,

  prefix: process.env.PREFIX || ".",
  mode: (process.env.BOT_MODE || "public").toLowerCase(),
  timezone: process.env.TIMEZONE || "Asia/Karachi",

  channelName: process.env.CHANNEL_NAME || "Shahzad Zakhmi",
  channelJid: process.env.CHANNEL_JID || "120363412390960714@newsletter",
  channelUrl:
    process.env.CHANNEL_URL ||
    "https://whatsapp.com/channel/0029Vb9kgmeld7nQ2BCcte22",

  menuImageUrl:
    process.env.MENU_IMAGE_URL ||
    "https://raw.githubusercontent.com/masoomdeewana07-code/Shahzad/refs/heads/master/design_02_panel_2.png",

  sessionDir: process.env.SESSION_DIR || "./session",
  dbDir: process.env.DB_DIR || "./database",
  tempDir: process.env.TEMP_DIR || "./temp",

  logLevel: process.env.LOG_LEVEL || "info",
  ytApiUrl: process.env.YT_API_URL || "",
  ytApiKey: process.env.YT_API_KEY || "",

  maxMediaMb: Number(process.env.MAX_MEDIA_MB || 64),
  port: Number(process.env.PORT || 8080)
};
