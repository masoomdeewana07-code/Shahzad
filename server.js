require("dotenv").config();

const path = require("path");
const express = require("express");
const cors = require("cors");
const config = require("../config");
const { createPairingRouter } = require("./routes/pairing");

function createWebServer(sessionProvider) {
  const app = express();

  app.set("trust proxy", 1);
  app.use(cors());
  app.use(express.json({ limit: "1mb" }));

  const publicDir = path.join(__dirname, "public");
  app.use(express.static(publicDir));

  app.get("/health", (req, res) => {
    res.status(200).json({
      ok: true,
      bot: config.botName || "SHAHZAD MD",
      uptime: process.uptime()
    });
  });

  app.use("/api", createPairingRouter(sessionProvider));

  app.use((req, res) => {
    res.status(404).json({ error: "Not found" });
  });

  const port = Number(process.env.PORT || config.port || 8080);
  const server = app.listen(port, "0.0.0.0", () => {
    console.log(`SHAHZAD MD Web Server listening on port ${port}`);
  });

  return { app, server };
}

module.exports = { createWebServer };
