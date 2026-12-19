const path = require("path");
const express = require("express");
const rateLimit = require("express-rate-limit");
const config = require("./config");
const { startBot } = require("./main");
const { ownerAuth } = require("./web/middleware/auth");
const { createPairingRouter } = require("./web/routes/pairing");

async function startServer() {
  const app = express();
  app.use(express.json({ limit: "64kb" }));

  const limiter = rateLimit({
    windowMs: 60 * 1000,
    max: 15,
    standardHeaders: true,
    legacyHeaders: false,
  });

  app.get("/health", (_req, res) => {
    res.json({ ok: true, bot: config.botName, uptime: process.uptime() });
  });

  const { manager, commands, runtime } = await startBot();

  app.use("/api", limiter, ownerAuth, createPairingRouter({ manager, commands, runtime }));
  app.use("/", ownerAuth, express.static(path.join(__dirname, "web/public")));

  const port = Number(process.env.PORT || config.port || 8080);
  app.listen(port, "0.0.0.0", () => {
    console.log(`${config.botName} pairing portal running on port ${port}`);
  });
}

startServer().catch((err) => {
  console.error("Server failed to start:", err);
  process.exit(1);
});
