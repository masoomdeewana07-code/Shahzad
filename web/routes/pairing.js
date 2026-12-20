const crypto = require("crypto");
const express = require("express");
const rateLimit = require("express-rate-limit");
const { z } = require("zod");

const phoneSchema = z.object({
  phone: z
    .string()
    .trim()
    .transform((v) => v.replace(/\D/g, ""))
    .refine((v) => v.length >= 8 && v.length <= 15, "Enter WhatsApp number with country code (digits only)."),
});

function createPairingRouter(sessionProvider = null) {
  const router = express.Router();
  const pendingPairs = new Map();

  const pairLimiter = rateLimit({
    windowMs: 10 * 60 * 1000,
    max: 5,
    standardHeaders: true,
    legacyHeaders: false,
  });

  router.get("/status", (_req, res) => {
    res.json({
      ok: true,
      bot: process.env.BOT_NAME || "SHAHZAD MD",
      owner: process.env.OWNER_NAME || "SHAHZAD JAKHMI",
      mode: process.env.BOT_MODE || "public",
    });
  });

  router.post("/pair", pairLimiter, async (req, res) => {
    const parsed = phoneSchema.safeParse(req.body || {});
    if (!parsed.success) {
      return res.status(400).json({ error: parsed.error.issues[0]?.message || "Invalid phone number." });
    }

    const sessionId = `sess_${crypto.randomBytes(12).toString("hex")}`;
    const expiresAt = Date.now() + 5 * 60 * 1000;

    if (!sessionProvider || typeof sessionProvider.requestPairingCode !== "function") {
      return res.status(503).json({
        error: "Pairing engine is not wired on this instance yet.",
      });
    }

    try {
      const code = await sessionProvider.requestPairingCode(sessionId, parsed.data.phone);
      pendingPairs.set(sessionId, { expiresAt });
      return res.status(200).json({
        sessionId,
        pairingCode: code,
        expiresInSeconds: 300,
      });
    } catch (err) {
      return res.status(502).json({
        error: err?.message || "Failed to generate pairing code.",
      });
    }
  });

  return router;
}

module.exports = { createPairingRouter };
