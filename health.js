const express = require("express");
const path = require("path");
const config = require("./config");
const pairingRouter = require("./web/routes/pairing");

function createHttpApp(stateRef) {
  const app = express();
  // Railway runs behind a trusted single proxy; use forwarded client IP for rate limits.
  app.set("trust proxy", 1);
  app.use(express.json({ limit: "1mb" }));

  const publicDir = config.publicDir || path.resolve(__dirname, "web/public");
  app.use(express.static(publicDir));

  app.use((req, res, next) => {
    req.botState = stateRef;
    next();
  });

  function getSessionStats() {
    const sm = stateRef.sessionManager;
    return sm && typeof sm.getStats === "function"
      ? sm.getStats()
      : {
          activeSessions: 0,
          connectedSessions: 0,
          connectingSessions: 0,
          pairingSessions: 0,
          savedSessions: 0,
          pairingInFlight: 0,
          maxSessions: config.maxSessions
        };
  }

  app.get("/health", (req, res) => {
    const rt = stateRef.runtime || {};
    const sm = stateRef.sessionManager;
    const ready = Boolean(rt.ready && sm);
    res.set("Cache-Control", "no-store");
    res.status(ready ? 200 : 503).json({
      ok: ready,
      service: config.botName,
      botReady: ready,
      mode: rt.mode || config.botMode,
      commandCount: stateRef.commandCount || 0,
      stats: getSessionStats(),
      lastError: rt.lastError || null,
      uptimeSec: Math.floor(process.uptime())
    });
  });

  // Public dashboard status exposes aggregate counts only, never phone numbers or session IDs.
  app.get("/api/status", (req, res) => {
    const rt = stateRef.runtime || {};
    const sm = stateRef.sessionManager;
    res.set("Cache-Control", "no-store");
    res.status(200).json({
      botName: config.botName,
      ownerName: config.ownerName,
      dpUrl: config.menuImageUrl,
      channelUrl: config.channelUrl,
      botReady: Boolean(rt.ready && sm),
      pairingReady: Boolean(rt.ready && sm && typeof sm.requestPairingCode === "function"),
      mode: rt.mode || config.botMode,
      prefix: rt.prefix || config.prefix,
      commandCount: stateRef.commandCount || 0,
      stats: getSessionStats(),
      uptimeSec: Math.floor(process.uptime())
    });
  });

  app.use("/api/pair", pairingRouter);

  app.get("/", (req, res) => {
    res.sendFile(path.join(publicDir, "index.html"));
  });

  return app;
}

module.exports = { createHttpApp };
