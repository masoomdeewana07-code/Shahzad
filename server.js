require("dotenv").config();

const express = require("express");
const path = require("path");
const rateLimit = require("express-rate-limit");

const config = require("./config");
const { SessionManager } = require("./lib/sessionManager");
const { createPairingRouter } = require("./web/routes/pairing");
const { loadCommands } = require("./handlers/command");
const { handleMessage } = require("./handlers/message");
const { handleSocketError, handleFatalError } = require("./handlers/error");
const { readMode } = require("./lib/modeStore");

const app = express();

app.set("trust proxy", 1);
app.use(express.json({ limit: "16kb" }));

const manager = new SessionManager();
const commands = loadCommands(
  path.join(__dirname, "commands")
);

const runtime = {
  prefix: config.prefix,
  mode: readMode(config.mode)
};

function createHandlers() {
  return {
    onMessage: async (sock, msg, sessionId) => {
      try {
        await handleMessage(
          sock,
          msg,
          commands,
          { ...runtime, sessionId },
          config
        );
      } catch (err) {
        handleSocketError(
          `session:${sessionId}:message`,
          err
        );
      }
    }
  };
}

const sessionProvider = {
  requestPairingCode: (sessionId, phone) =>
    manager.requestPairingCode(
      sessionId,
      phone,
      createHandlers()
    ),

  getStatus: (sessionId) =>
    manager.getStatus(sessionId)
};

const limiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 30,
  standardHeaders: true,
  legacyHeaders: false
});

app.get("/health", (req, res) => {
  res.status(200).json({
    ok: true,
    bot: config.botName,
    uptime: Math.floor(process.uptime())
  });
});

app.use("/", limiter,
  express.static(
    path.join(__dirname, "web", "public")
  )
);

app.use(
  "/api",
  limiter,
  createPairingRouter(sessionProvider)
);

app.use((err, req, res, next) => {
  handleSocketError("HTTP", err);
  res.status(500).json({
    error: "Internal server error."
  });
});

process.on("uncaughtException", err => {
  handleFatalError("uncaughtException", err);
});

process.on("unhandledRejection", err => {
  handleFatalError("unhandledRejection", err);
});

const PORT = Number(process.env.PORT || 8080);

const server = app.listen(PORT, "0.0.0.0", () => {
  console.log(
    `${config.botName} Portal running on port ${PORT}`
  );
});

async function shutdown() {
  console.log("Shutting down SHAHZAD MD...");

  server.close();

  await manager.closeAll();

  process.exit(0);
}

process.on("SIGTERM", shutdown);
process.on("SIGINT", shutdown);
