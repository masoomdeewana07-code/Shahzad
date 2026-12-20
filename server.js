require("dotenv").config();
const express = require("express");
const path = require("path");
const rateLimit = require("express-rate-limit");
const { createPairingRouter } = require("./web/routes/pairing");

const app = express();
app.set("trust proxy", 1);
app.use(express.json({ limit: "64kb" }));

const portalLimiter = rateLimit({
  windowMs: Number(process.env.RATE_LIMIT_WINDOW_MS || 15 * 60 * 1000),
  max: Number(process.env.RATE_LIMIT_MAX || 60),
  standardHeaders: true,
  legacyHeaders: false,
});

app.get("/health", (_req, res) => {
  res.status(200).json({
    ok: true,
    bot: process.env.BOT_NAME || "SHAHZAD MD",
    timezone: process.env.TIMEZONE || "Asia/Karachi",
    uptimeSec: Math.floor(process.uptime()),
  });
});

app.use("/", portalLimiter, express.static(path.join(__dirname, "web", "public")));
app.use("/api", portalLimiter, createPairingRouter());

const port = Number(process.env.PORT || 8080);
app.listen(port, () => {
  console.log(`SHAHZAD MD portal listening on port ${port}`);
});
