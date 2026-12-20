const crypto = require("crypto");
const express = require("express");
const rateLimit = require("express-rate-limit");
const { z } = require("zod");

const { deleteSession } = require("../../lib/sessionManager");

const phoneSchema = z.object({
  phone: z
    .string()
    .trim()
    .regex(/^\+?[0-9][0-9\s()-]{7,19}$/, "Enter a valid WhatsApp number.")
    .transform((value) => value.replace(/\D/g, ""))
    .refine(
      (value) => /^[1-9]\d{7,14}$/.test(value),
      "Use country code with 8 to 15 digits."
    )
});

function createPairingRouter(sessionProvider) {
  const router = express.Router();

  const pending = new Map();
  const phoneAttempts = new Map();

  const PHONE_WINDOW = Number(process.env.RATE_LIMIT_WINDOW_MS || 15 * 60 * 1000);
  const PHONE_MAX = 3;
  const PAIR_TTL = 5 * 60 * 1000;

  const pairLimiter = rateLimit({
    windowMs: PHONE_WINDOW,
    max: Number(process.env.RATE_LIMIT_MAX || 30),
    standardHeaders: true,
    legacyHeaders: false,
    message: {
      error: "Too many requests. Try again later."
    }
  });

  function allowPhone(phone) {
    const now = Date.now();
    const old = (phoneAttempts.get(phone) || []).filter(
      (time) => now - time < PHONE_WINDOW
    );

    if (old.length >= PHONE_MAX) {
      phoneAttempts.set(phone, old);
      return false;
    }

    old.push(now);
    phoneAttempts.set(phone, old);
    return true;
  }

  const cleanupTimer = setInterval(async () => {
    const now = Date.now();

    for (const [id, item] of pending) {
      if (item.expiresAt <= now) {
        pending.delete(id);
        const status = sessionProvider?.getStatus?.(id);

        if (status?.status !== "connected") {
          if (typeof sessionProvider?.closeSession === "function") {
            await sessionProvider.closeSession(id, true).catch(() => {});
          } else {
            deleteSession(id);
          }
        }
      }
    }

    for (const [phone, times] of phoneAttempts) {
      const recent = times.filter((time) => now - time < PHONE_WINDOW);
      if (recent.length) {
        phoneAttempts.set(phone, recent);
      } else {
        phoneAttempts.delete(phone);
      }
    }
  }, 60000);

  cleanupTimer.unref?.();

  router.get("/status", (req, res) => {
    res.set("Cache-Control", "no-store");
    res.json({
      ok: true,
      bot: process.env.BOT_NAME || "SHAHZAD MD",
      owner: process.env.OWNER_NAME || "SHAHZAD JAKHMI",
      mode: process.env.BOT_MODE || "public",
      channelUrl: process.env.CHANNEL_URL || "",
      menuImageUrl: process.env.MENU_IMAGE_URL || ""
    });
  });

  router.post("/pair", pairLimiter, async (req, res) => {
    res.set("Cache-Control", "no-store");

    const parsed = phoneSchema.safeParse(req.body || {});
    if (!parsed.success) {
      return res.status(400).json({
        error: parsed.error.issues[0]?.message || "Invalid phone number."
      });
    }

    const phone = parsed.data.phone;
    if (!allowPhone(phone)) {
      return res.status(429).json({
        error: "This number has reached its pairing limit."
      });
    }

    if (
      !sessionProvider ||
      typeof sessionProvider.requestPairingCode !== "function"
    ) {
      return res.status(503).json({
        error: "Pairing service unavailable."
      });
    }

    const sessionId = `sess_${crypto.randomBytes(16).toString("hex")}`;

    try {
      const pairingCode = await sessionProvider.requestPairingCode(
        sessionId,
        phone
      );

      pending.set(sessionId, {
        expiresAt: Date.now() + PAIR_TTL
      });

      return res.status(200).json({
        pairingCode,
        expiresInSeconds: 300
      });
    } catch (err) {
      if (typeof sessionProvider?.closeSession === "function") {
        await sessionProvider.closeSession(sessionId, true).catch(() => {});
      } else {
        deleteSession(sessionId);
      }

      console.error("[PAIRING ERROR]", err?.message || err);
      return res.status(502).json({
        error: "Could not generate pairing code. Please try again."
      });
    }
  });

  return router;
}

module.exports = {
  createPairingRouter
};
