const path = require("path");

function parseOwnerNumbers(raw) {
  return String(raw || "")
    .split(",")
    .map((n) => n.replace(/\D/g, ""))
    .filter((n) => /^[1-9]\d{7,14}$/.test(n));
}

const ownersFromEnv = parseOwnerNumbers(process.env.OWNER_NUMBERS || "");
const botNumNormalized = String(process.env.BOT_NUMBER || "").replace(/\D/g, "");
if (ownersFromEnv.length === 0 && /^[1-9]\d{7,14}$/.test(botNumNormalized)) {
  ownersFromEnv.push(botNumNormalized);
}

const config = {
  botName: process.env.BOT_NAME || "SHAHZAD MD",
  ownerName: process.env.OWNER_NAME || "SHAHZAD ZAKHMI",
  ownerContact: process.env.OWNER_CONTACT || "03067293211",
  botNumber: botNumNormalized || "923067293211",
  ownerNumbers: ownersFromEnv,
  prefix: process.env.PREFIX || ".",
  botMode: (process.env.BOT_MODE || "public").toLowerCase() === "private" ? "private" : "public",
  timezone: process.env.TIMEZONE || "Asia/Karachi",

  channelName: process.env.CHANNEL_NAME || "Shahzad Zakhmi",
  channelJid: process.env.CHANNEL_JID || "120363412390960714@newsletter",
  channelUrl: process.env.CHANNEL_URL || "https://whatsapp.com/channel/0029Vb9kgmeld7nQ2BCcte22",
  menuImageUrl:
    process.env.MENU_IMAGE_URL ||
    "https://raw.githubusercontent.com/masoomdeewana07-code/Shahzad/refs/heads/master/design_02_panel_2.png",

  sessionsDir: path.resolve(process.cwd(), process.env.SESSION_DIR || "./session"),
  dataDir: path.resolve(process.cwd(), process.env.DB_DIR || "./database"),
  tempDir: path.resolve(process.cwd(), process.env.TEMP_DIR || "./temp"),
  logLevel: process.env.LOG_LEVEL || "info",
  maxMediaMb: Math.max(1, Number(process.env.MAX_MEDIA_MB || 64)),
  port: Math.max(1, Number(process.env.PORT || 8080)),
  maxSessions: Math.max(1, Number(process.env.MAX_SESSIONS || 1000)),
  publicDir: process.env.PUBLIC_DIR || "",

  panelUser: process.env.PANEL_USER || "admin",
  panelPass: process.env.PANEL_PASS || "change_this_strong_password",
  rateLimitWindowMs: Number(process.env.RATE_LIMIT_WINDOW_MS || 900000),
  rateLimitMax: Number(process.env.RATE_LIMIT_MAX || 30),
  phonePairLimit: Number(process.env.PHONE_PAIR_LIMIT || 5),
  pairingCodeTtlSeconds: Number(process.env.PAIRING_CODE_TTL_SECONDS || 300)
};

module.exports = config;
