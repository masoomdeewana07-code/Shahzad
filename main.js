const fs = require("fs");
const path = require("path");
const pino = require("pino");
const {
  default: makeWASocket,
  useMultiFileAuthState,
  DisconnectReason,
  fetchLatestBaileysVersion,
} = require("@whiskeysockets/baileys");

const config = require("./config");
const { loadCommands } = require("./handlers/command");
const { handleMessage } = require("./handlers/message");
const { handleReaction } = require("./handlers/reaction");
const { handleGroupUpdate } = require("./handlers/group");
const { handleSocketError } = require("./handlers/error");

function ensureDirs() {
  const dirs = [
    config.sessionDir,
    "./database",
    "./logs",
    "./temp/downloads",
    "./temp/audio",
    "./temp/video",
    "./temp/stickers",
  ];
  for (const dir of dirs) {
    fs.mkdirSync(path.resolve(dir), { recursive: true });
  }
}

async function startBot() {
  ensureDirs();

  const commands = loadCommands(path.join(__dirname, "commands"));
  const { state, saveCreds } = await useMultiFileAuthState(config.sessionDir);
  const { version } = await fetchLatestBaileysVersion();

  const sock = makeWASocket({
    version,
    logger: pino({ level: config.logLevel }),
    auth: state,
    printQRInTerminal: true,
    browser: [config.botName, "Chrome", "1.0.0"],
  });

  sock.ev.on("creds.update", saveCreds);

  sock.ev.on("connection.update", ({ connection, lastDisconnect }) => {
    if (connection === "open") {
      console.log(`${config.botName} connected successfully.`);
    } else if (connection === "close") {
      const code = lastDisconnect?.error?.output?.statusCode;
      const shouldReconnect = code !== DisconnectReason.loggedOut;
      console.log(`Connection closed (code: ${code}). Reconnect: ${shouldReconnect}`);
      if (shouldReconnect) {
        setTimeout(() => startBot(), 3000);
      }
    }
  });

  sock.ev.on("messages.upsert", async ({ messages, type }) => {
    if (type !== "notify") return;
    for (const msg of messages) {
      if (!msg.message || msg.key.fromMe) continue;
      try {
        await handleMessage(sock, msg, commands);
      } catch (err) {
        handleSocketError("messages.upsert", err);
      }
    }
  });

  sock.ev.on("messages.reaction", async (reactions) => {
    try {
      await handleReaction(sock, reactions);
    } catch (err) {
      handleSocketError("messages.reaction", err);
    }
  });

  sock.ev.on("group-participants.update", async (update) => {
    try {
      await handleGroupUpdate(sock, update);
    } catch (err) {
      handleSocketError("group-participants.update", err);
    }
  });
}

module.exports = { startBot };
