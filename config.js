require("dotenv").config();

const parseList = (val = "") =>
  val
    .split(",")
    .map((s) => s.trim())
    .filter(Boolean);

module.exports = {
  botName: process.env.BOT_NAME || "SHAHZAD MD",
  ownerName: process.env.OWNER_NAME || "SHAHZAD JAKHMI",
  ownerContact: process.env.OWNER_CONTACT || "03067293211",
  botNumber: process.env.BOT_NUMBER || "923124214063",
  ownerNumbers: parseList(process.env.OWNER_NUMBERS || "923067293211"),
  prefix: process.env.PREFIX || ".",
  mode: (process.env.BOT_MODE || "public").toLowerCase(),
  timezone: process.env.TIMEZONE || "Asia/Karachi",
  channelName: process.env.CHANNEL_NAME || "Shahzad Zakhmi",
  channelUrl:
    process.env.CHANNEL_URL ||
    "https://whatsapp.com/channel/0029Vb9kgmeld7nQ2BCcte22",
  channelJid:
    process.env.CHANNEL_JID || "120363412390960714@newsletter",
  menuImageUrl:
    process.env.MENU_IMAGE_URL ||
    "https://raw.githubusercontent.com/masoomdeewana07-code/Shahzad/refs/heads/master/design_02_panel_2.png",
  sessionDir: process.env.SESSION_DIR || "./session",
  dbDir: process.env.DB_DIR || "./database",
  logLevel: process.env.LOG_LEVEL || "info",
  port: Number(process.env.PORT || 3000),
};
