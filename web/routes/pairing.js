const express = require("express");
const config = require("../../config");
const { listSessions, sanitizeSessionId } = require("../../lib/sessionManager");

function createPairingRouter({ manager, commands, runtime }) {
  const router = express.Router();

  router.get("/status", (_req, res) => {
    const sessions = listSessions().map((id) => manager.getStatus(id));
    res.json({
      botName: config.botName,
      ownerName: config.ownerName,
      mode: runtime.mode,
      prefix: runtime.prefix,
      commandsCount: commands.size,
      channelName: config.channelName,
      channelUrl: config.channelUrl,
      sessions,
    });
  });

  router.post("/pairing", async (req, res) => {
    try {
      const sessionId = sanitizeSessionId(req.body?.sessionId || "default");
      const phoneNumber = String(req.body?.phoneNumber || "").replace(/\D/g, "");

      if (phoneNumber.length < 10) {
        return res.status(400).json({ error: "Valid WhatsApp number with country code is required." });
      }

      if (!manager.sockets.has(sessionId)) {
        await manager.connectSession(sessionId, {});
      }

      const code = await manager.requestPairingCode(sessionId, phoneNumber);
      return res.json({ ok: true, sessionId, pairingCode: code });
    } catch (err) {
      return res.status(500).json({ ok: false, error: err.message || "Pairing failed" });
    }
  });

  return router;
}

module.exports = { createPairingRouter };
