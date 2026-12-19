require("dotenv").config();

const config = {
  botName: process.env.BOT_NAME || "SHAHZAD-MD",
  prefix: process.env.PREFIX || ".",
  ownerNumbers: (process.env.OWNER_NUMBER || "")
    .split(",")
    .map((n) => n.trim())
    .filter(Boolean),
  sessionDir: process.env.SESSION_DIR || "./session",
  logLevel: process.env.LOG_LEVEL || "info",
};

module.exports = config;
