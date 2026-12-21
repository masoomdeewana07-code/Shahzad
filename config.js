const path = require("path");

function parseOwnerNumbers(raw) {
  return String(raw || "")
    .split(",")
    .map((n) => n.replace(/\D/g, ""))
    .filter((n) => /^[1-9]\d{7,14}$/.test(n));
}

const config = {
  botName: process.env.BOT_NAME || "SHAHZAD MD",
  ownerName: process.env.OWNER_NAME || "SHAHZAD ZAKHMI 007",
  ownerNumbers: parseOwnerNumbers(process.env.OWNER_NUMBERS || ""),
  prefix: process.env.PREFIX || ".",
  botMode: (process.env.BOT_MODE || "public").toLowerCase() === "private" ? "private" : "public",
  channelUrl: process.env.CHANNEL_URL || "",
  menuImageUrl: process.env.MENU_IMAGE_URL || "",
  port: Math.max(1, Number(process.env.PORT || 8080)),
  maxSessions: Math.max(1, Number(process.env.MAX_SESSIONS || 1000)),
  sessionsDir: path.resolve(process.cwd(), process.env.SESSIONS_DIR || "sessions"),
  dataDir: path.resolve(process.cwd(), process.env.DATA_DIR || "data"),
  publicDir: process.env.PUBLIC_DIR || "",
  rateLimitWindowMs: Number(process.env.RATE_LIMIT_WINDOW_MS || 15 * 60 * 1000),
  phonePairLimit: Number(process.env.PHONE_PAIR_LIMIT || 5),
  pairingCodeTtlSeconds: Number(process.env.PAIRING_CODE_TTL_SECONDS || 300)
};

module.exports = config;
