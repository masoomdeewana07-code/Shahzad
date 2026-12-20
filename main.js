const fs = require("fs");
const path = require("path");

const config = require("./config");
const { loadCommands } = require("./handlers/command");
const { handleMessage } = require("./handlers/message");
const { handleSocketError } = require("./handlers/error");
const { SessionManager, listSessions } =
  require("./lib/sessionManager");
const { readMode } = require("./lib/modeStore");

function ensureBaseDirs() {
  [
    config.sessionDir,
    config.dbDir,
    config.tempDir,
    "./logs"
  ].forEach(dir => {
    fs.mkdirSync(path.resolve(dir), {
      recursive: true
    });
  });
}

async function startBot(sessionIds = []) {
  ensureBaseDirs();

  const commands = loadCommands(
    path.join(__dirname, "commands")
  );

  const manager = new SessionManager();

  const runtime = {
    prefix: config.prefix,
    mode: readMode(config.mode)
  };

  const existing = listSessions();

  const targets = [
    ...new Set([...existing, ...sessionIds])
  ];

  for (const sessionId of targets) {
    await manager.createSession(sessionId, {
      onMessage: async (sock, msg, activeId) => {
        try {
          await handleMessage(
            sock,
            msg,
            commands,
            {
              ...runtime,
              sessionId: activeId
            },
            config
          );
        } catch (err) {
          handleSocketError(
            `session:${activeId}`,
            err
          );
        }
      }
    });
  }

  return {
    manager,
    commands,
    runtime
  };
}

module.exports = {
  startBot
};
