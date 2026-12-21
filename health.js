const express = require("express");
const path = require("path");
const config = require("./config");
const pairingRouter = require("./web/routes/pairing");

function createHttpApp(stateRef) {
  const app = express();
  app.use(express.json({ limit: "1mb" }));

  const publicDir = config.publicDir || path.resolve(__dirname, "web/public");
  app.use(express.static(publicDir));

  app.use((req, res, next) => {
    req.botState = stateRef;
    next();
  });

  app.get("/health", (req, res) => {
    const rt = stateRef.runtime;
    const sm = stateRef.sessionManager;
    const ready = Boolean(rt?.ready && sm);
    res.status(ready ? 200 : 503).json({
      ok: ready,
      service: config.botName,
      botReady: ready,
      mode: rt?.mode || config.botMode,
      commandCount: stateRef.commandCount || 0,
      lastError: rt?.lastError || null,
      uptimeSec: Math.floor(process.uptime())
    });
  });

  app.get("/api/status", (req, res) => {
    const rt = stateRef.runtime;
    const sm = stateRef.sessionManager;
    const stats = sm && typeof sm.getStats === "function" ? sm.getStats() : { activeSessions: 0 };
    res.status(200).json({
      botReady: Boolean(rt?.ready && sm),
      pairingReady: Boolean(rt?.ready && sm && typeof sm.requestPairingCode === "function"),
      mode: rt?.mode || config.botMode,
      prefix: rt?.prefix || config.prefix,
      commandCount: stateRef.commandCount || 0,
      stats,
      lastError: rt?.lastError || null
    });
  });

  app.use("/api/pair", pairingRouter);

  app.get("/", (req, res) => {
    res.sendFile(path.join(publicDir, "index.html"));
  });

  return app;
}

module.exports = { createHttpApp };
