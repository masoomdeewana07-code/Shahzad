const fs = require("fs");
const path = require("path");
const config = require("./config");
const { loadCommands } = require("./handlers/command");
const { handleMessage } = require("./handlers/message");
const { handleSocketError } = require("./handlers/error");
const { SessionManager, listSessions } = require("./lib/sessionManager");
const { readMode } = require("./lib/modeStore");

function ensureBaseDirs() {
  for (const dir of [
    config.sessionDir,
    config.dbDir,
    "./logs",
    "./temp/downloads",
    "./temp/audio",
    "./temp/video",
    "./temp/stickers",
  ]) {
    fs.mkdirSync(path.resolve(dir), { recursive: true });
  }
}

async function startBot(sessionIds = []) {
  ensureBaseDirs();

  const commands = loadCommands(path.join(__dirname, "commands"));
  const manager = new SessionManager();
  const runtime = { prefix: config.prefix, mode: readMode("public") };

  const existing = listSessions();
  const targets = [...new Set(["default", ...existing, ...sessionIds])];

  for (const sid of targets) {
    await manager.connectSession(sid, {
      onMessage: async (sock, msg, activeSessionId) => {
        try {
          await handleMessage(sock, msg, commands, {
            ...runtime,
            sessionId: activeSessionId,
          });
        } catch (err) {
          handleSocketError(`session:${activeSessionId}:message`, err);
        }
      },
    });
  }

  return { manager, commands, runtime };
}

module.exports = { startBot };
