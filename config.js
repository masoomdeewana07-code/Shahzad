require("dotenv").config();

const path = require("path");

const ROOT_DIR = __dirname;

function abs(relOrAbs, fallback) {
  const chosen = typeof relOrAbs === "string" && relOrAbs.trim()
    ? relOrAbs.trim()
    : fallback;

  return path.isAbsolute(chosen)
    ? path.normalize(chosen)
    : path.resolve(ROOT_DIR, chosen);
}

function parseList(val) {
  if (Array.isArray(val)) {
    return val.map(String).map(s => s.trim()).filter(Boolean);
  }

  if (typeof val === "string") {
    return val.split(",").map(s => s.trim()).filter(Boolean);
  }

  return [];
}

const sessionsDir = abs(
  process.env.SESSION_DIR || process.env.SESSIONS_DIR,
  "./session"
);

const dataDir = abs(
  process.env.DB_DIR || process.env.DATA_DIR,
  "./database"
);

const tempDir = abs(process.env.TEMP_DIR, "./temp");
const publicDir = abs(process.env.PUBLIC_DIR, "./web/public");

const ownerNumbers = parseList(
  process.env.OWNER_NUMBERS ||
  process.env.OWNER_NUMBER ||
  process.env.BOT_NUMBER ||
  "923067293211"
);

module.exports = {
  rootDir: ROOT_DIR,
  port: Number(process.env.PORT || 8080),
  host: process.env.HOST || "0.0.0.0",

  sessionsDir,
  sessionDir: sessionsDir,
  dataDir,
  dbDir: dataDir,
  tempDir,
  publicDir,

  logLevel: process.env.LOG_LEVEL || "info",
  maxMediaMb: Number(process.env.MAX_MEDIA_MB || 64),

  panelUser: process.env.PANEL_USER || "admin",
  panelPass: process.env.PANEL_PASS || "",

  maxSessions: Number(process.env.MAX_SESSIONS || 1000),
  pairingCodeTtlSeconds: Number(process.env.PAIRING_CODE_TTL_SECONDS || 300),
  rateLimitWindowMs: Number(process.env.RATE_LIMIT_WINDOW_MS || 900000),
  rateLimitMax: Number(process.env.RATE_LIMIT_MAX || 30),
  phonePairLimit: Number(process.env.PHONE_PAIR_LIMIT || 5),
  sessionIdSecret: process.env.SESSION_ID_SECRET || "",

  botName: process.env.BOT_NAME || "SHAHZAD MD",
  ownerName: process.env.OWNER_NAME || "SHAHZAD ZAKHMI",
  ownerContact: process.env.OWNER_CONTACT || "03067293211",
  botNumber: process.env.BOT_NUMBER || "923067293211",
  ownerNumbers,

  prefix: process.env.PREFIX || ".",
  botMode: (process.env.BOT_MODE || "public").toLowerCase(),
  timezone: process.env.TIMEZONE || "Asia/Karachi",

  channelName: process.env.CHANNEL_NAME || "Shahzad Zakhmi",
  channelJid: process.env.CHANNEL_JID || "120363412390960714@newsletter",

  channelUrl:
    process.env.CHANNEL_URL ||
    "https://whatsapp.com/channel/0029Vb9kgmeld7nQ2BCcte22",

  menuImageUrl:
    process.env.MENU_IMAGE_URL ||
    "https://raw.githubusercontent.com/masoomdeewana07-code/Shahzad/refs/heads/master/design_02_panel_2.png"
};
