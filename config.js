const path = require("path");

const ROOT_DIR = __dirname;

function abs(relOrAbs) {
  if (!relOrAbs) return ROOT_DIR;
  return path.isAbsolute(relOrAbs) ? path.normalize(relOrAbs) : path.resolve(ROOT_DIR, relOrAbs);
}

function parseList(val) {
  if (Array.isArray(val)) return val.map(String).map((s) => s.trim()).filter(Boolean);
  if (typeof val === "string") return val.split(",").map((s) => s.trim()).filter(Boolean);
  return [];
}

const ownerNumbers = parseList(process.env.OWNER_NUMBERS || process.env.OWNER_NUMBER || "923067293211");

module.exports = {
  rootDir: ROOT_DIR,
  port: Number(process.env.PORT || 8080),
  host: process.env.HOST || "0.0.0.0",

  sessionsDir: abs(process.env.SESSIONS_DIR || "./session"),
  dataDir: abs(process.env.DATA_DIR || "./database"),
  tempDir: abs(process.env.TEMP_DIR || "./temp"),
  publicDir: abs(process.env.PUBLIC_DIR || "./web/public"),

  maxSessions: Number(process.env.MAX_SESSIONS || 25),
  pairingCodeTtlSeconds: Number(process.env.PAIRING_CODE_TTL_SECONDS || 120),
  rateLimitWindowMs: Number(process.env.RATE_LIMIT_WINDOW_MS || 60000),
  phonePairLimit: Number(process.env.PHONE_PAIR_LIMIT || 3),
  sessionIdSecret: process.env.SESSION_ID_SECRET || "",

  botName: process.env.BOT_NAME || "SHAHZAD MD",
  ownerName: process.env.OWNER_NAME || "SHAHZAD ZAKHMI 007",
  ownerNumbers,
  prefix: process.env.PREFIX || ".",
  botMode: (process.env.BOT_MODE || "public").toLowerCase(),
  timezone: process.env.TIMEZONE || "Asia/Karachi",
  channelUrl: process.env.CHANNEL_URL || ""
};
