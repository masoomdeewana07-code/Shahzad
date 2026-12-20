require("dotenv").config();

const fs = require("fs");
const path = require("path");
const express = require("express");

const mainModule = require("./main");
const healthModule = require("./health");
const { handleFatalError } = require("./handlers/error");
const config = require("./config");

let createPairingRouter = null;
try {
  ({ createPairingRouter } = require("./routes/pair"));
} catch (_) {
  try {
    ({ createPairingRouter } = require("./handlers/routes/pair"));
  } catch (_) {
    createPairingRouter = null;
  }
}

const { startBot } = mainModule;
const { startHealthServer } = healthModule;

const PORT = Number(process.env.PORT || config.port || 8080);
const PUBLIC_DIR = path.join(__dirname, "public");

function attachPortalToApp(app, runtime = {}, commands = null) {
  if (!app || typeof app.use !== "function") return false;

  app.use(express.json({ limit: "1mb" }));

  if (fs.existsSync(PUBLIC_DIR)) {
    app.use(express.static(PUBLIC_DIR));
  }

  const sessionManager =
    runtime.sessionManager ||
    mainModule.sessionManager ||
    healthModule.sessionManager ||
    null;

  const handlers = runtime.handlers || mainModule.handlers || {};

  if (typeof createPairingRouter === "function") {
    app.use("/api", createPairingRouter(sessionManager, handlers));
  } else {
    app.get("/api/status", (_req, res) => {
      const stats =
        typeof sessionManager?.getStats === "function"
          ? sessionManager.getStats()
          : {
              activeSockets: sessionManager?.sockets?.size ?? 0,
              maxSessions: Number(process.env.MAX_SESSIONS || 1000)
            };

      res.json({
        ok: true,
        bot: config.botName || process.env.BOT_NAME || "SHAHZAD MD",
        owner: config.ownerName || process.env.OWNER_NAME || "SHAHZAD JAKHMI",
        mode: runtime.mode || config.mode || "public",
        commands: commands?.size ?? 0,
        activeSessions: stats.activeSockets,
        maxSessions: stats.maxSessions
      });
    });

    app.post("/api/pair", async (req, res) => {
      const phone = String(req.body?.phone || "").replace(/\D/g, "");
      if (phone.length < 8 || phone.length > 15) {
        return res.status(400).json({ error: "Invalid WhatsApp number." });
      }
      if (!sessionManager || typeof sessionManager.requestPairingCode !== "function") {
        return res.status(503).json({ error: "Pairing service unavailable." });
      }

      try {
        const sessionId = `user_${phone}`;
        const pairingCode = await sessionManager.requestPairingCode(
          sessionId,
          phone,
          handlers
        );
        const stats =
          typeof sessionManager?.getStats === "function"
            ? sessionManager.getStats()
            : {
                activeSockets: sessionManager?.sockets?.size ?? 0,
                maxSessions: Number(process.env.MAX_SESSIONS || 1000)
              };

        return res.json({
          sessionId,
          pairingCode,
          status: pairingCode ? "pairing_ready" : "already_linked",
          activeSessions: stats.activeSockets,
          maxSessions: stats.maxSessions
        });
      } catch (err) {
        return res.status(502).json({ error: err?.message || "Pairing failed." });
      }
    });
  }

  if (fs.existsSync(path.join(PUBLIC_DIR, "index.html"))) {
    app.get("/", (_req, res) => {
      res.sendFile(path.join(PUBLIC_DIR, "index.html"));
    });
  }

  return true;
}

const healthInstance = startHealthServer(PORT);
const sharedApp =
  healthInstance?.app || healthModule.app || mainModule.app || null;

if (sharedApp) {
  attachPortalToApp(sharedApp, {}, null);
}

process.on("uncaughtException", (err) => handleFatalError("uncaughtException", err));
process.on("unhandledRejection", (err) => handleFatalError("unhandledRejection", err));

startBot()
  .then(async ({ commands, runtime = {} }) => {
    const app = runtime.app || sharedApp;
    if (app) {
      attachPortalToApp(app, runtime, commands);
    }

    const sessionManager =
      runtime.sessionManager ||
      mainModule.sessionManager ||
      healthModule.sessionManager ||
      null;

    const handlers = runtime.handlers || mainModule.handlers || {};
    if (typeof sessionManager?.restoreSessions === "function") {
      await sessionManager.restoreSessions(handlers).catch((err) => {
        console.error("[SESSION RESTORE ERROR]", err?.message || err);
      });
    }

    console.log(
      `SHAHZAD MD ready | Mode: ${runtime.mode || "public"} | Commands: ${commands?.size ?? 0}`
    );
  })
  .catch((err) => handleFatalError("startBot", err));
