require("dotenv").config();

const fs = require("fs");
const path = require("path");
const express = require("express");
const cors = require("cors");
const config = require("./config");

let createPairingRouter = null;
try {
  ({ createPairingRouter } = require("./web/routes/pairing"));
} catch (_) {
  createPairingRouter = null;
}

function resolvePublicDir() {
  const webPublic = path.resolve(__dirname, "web", "public");
  const rootPublic = path.resolve(__dirname, "public");

  if (config.publicDir) {
    const customDir = path.resolve(__dirname, config.publicDir);
    if (fs.existsSync(path.join(customDir, "index.html"))) {
      return customDir;
    }
  }
  if (fs.existsSync(path.join(webPublic, "index.html"))) {
    return webPublic;
  }
  if (fs.existsSync(path.join(rootPublic, "index.html"))) {
    return rootPublic;
  }
  return webPublic;
}

function getSessionStats(sessionProvider) {
  const manager =
    typeof sessionProvider === "function"
      ? sessionProvider()
      : sessionProvider?.sessionManager || sessionProvider || null;

  if (typeof manager?.getStats === "function") {
    return { manager, stats: manager.getStats() };
  }

  return {
    manager,
    stats: {
      activeSockets: manager?.sockets?.size ?? 0,
      maxSessions: config.maxSessions
    }
  };
}

function createWebServer(sessionProvider) {
  const app = express();
  const publicDir = resolvePublicDir();

  app.disable("x-powered-by");
  app.set("trust proxy", 1);
  app.use(cors());
  app.use(express.json({ limit: "64kb" }));

  app.use((req, res, next) => {
    res.setHeader("X-Content-Type-Options", "nosniff");
    if (req.path.startsWith("/api/") || req.path === "/health") {
      res.setHeader("Cache-Control", "no-store");
    }
    next();
  });

  app.use(
    express.static(publicDir, {
      extensions: ["html"],
      maxAge: "5m"
    })
  );

  app.get("/health", (req, res) => {
    const { stats } = getSessionStats(sessionProvider);
    res.status(200).json({
      ok: true,
      bot: config.botName,
      owner: config.ownerName,
      timezone: config.timezone,
      uptime: process.uptime(),
      activeSessions: stats.activeSockets,
      maxSessions: stats.maxSessions
    });
  });

  app.get("/api/status", (req, res) => {
    const { manager, stats } = getSessionStats(sessionProvider);
    res.status(200).json({
      ok: true,
      bot: config.botName,
      owner: config.ownerName,
      contact: config.ownerContact,
      botNumber: config.botNumber,
      prefix: config.prefix,
      mode: config.botMode,
      timezone: config.timezone,
      channelName: config.channelName,
      channelJid: config.channelJid,
      channelUrl: config.channelUrl,
      menuImageUrl: config.menuImageUrl,
      pairingReady: Boolean(manager && typeof manager.requestPairingCode === "function"),
      activeSessions: stats.activeSockets,
      maxSessions: stats.maxSessions
    });
  });

  if (typeof createPairingRouter === "function") {
    app.use("/api", createPairingRouter(sessionProvider));
  } else {
    app.post("/api/pair", async (req, res) => {
      const { manager, stats } = getSessionStats(sessionProvider);
      if (!manager || typeof manager.requestPairingCode !== "function") {
        return res.status(503).json({
          ok: false,
          error: "Pairing service is still starting up. Please try again."
        });
      }

      const phone = String(req.body?.phone || "").replace(/\D/g, "");
      if (!/^[1-9]\d{7,14}$/.test(phone)) {
        return res.status(400).json({
          ok: false,
          error: "Enter a valid WhatsApp number with country code (8 to 15 digits)."
        });
      }

      const sessionId = `user_${phone}`;
      try {
        const pairingCode = await manager.requestPairingCode(sessionId, phone);
        return res.status(200).json({
          ok: true,
          sessionId,
          pairingCode: pairingCode || null,
          status: pairingCode ? "pairing_ready" : "already_linked",
          expiresInSeconds: pairingCode ? config.pairingCodeTtlSeconds : 0,
          activeSessions: stats.activeSockets,
          maxSessions: stats.maxSessions
        });
      } catch (err) {
        return res.status(502).json({
          ok: false,
          error: err?.message || "Could not generate pairing code."
        });
      }
    });
  }

  app.get("/", (req, res) => {
    const indexPath = path.join(publicDir, "index.html");
    if (fs.existsSync(indexPath)) {
      return res.status(200).sendFile(indexPath);
    }
    return res.status(200).json({
      ok: true,
      bot: config.botName,
      uptime: process.uptime(),
      note: "index.html not found"
    });
  });

  app.use((req, res) => {
    res.status(404).json({ ok: false, error: "Not found" });
  });

  app.use((err, req, res, next) => {
    console.error("[SERVER ERROR]", err?.message || err);
    if (res.headersSent) return next(err);
    res.status(500).json({ ok: false, error: "Internal server error" });
  });

  const port = Number(process.env.PORT || config.port || 8080);
  const server = app.listen(port, "0.0.0.0", () => {
    console.log(`[SERVER] ${config.botName} listening on port ${port}`);
    console.log(`[SERVER] Serving static files from: ${publicDir}`);
  });

  return { app, server };
}

module.exports = { createWebServer };
