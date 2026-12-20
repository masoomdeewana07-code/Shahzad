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

function createPairingRouter(sessionProvider, handlers = {}) {
  const router = express.Router();

  const pending = new Map();
  const phoneAttempts = new Map();

  const PHONE_WINDOW = Number(process.env.RATE_LIMIT_WINDOW_MS || 15 * 60 * 1000);
  const PHONE_MAX = Number(process.env.PHONE_PAIR_LIMIT || 3);
  const PAIR_TTL = Number(process.env.PAIR_TTL_MS || 5 * 60 * 1000);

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
    const recent = (phoneAttempts.get(phone) || []).filter(
      (time) => now - time < PHONE_WINDOW
    );

    if (recent.length >= PHONE_MAX) {
      phoneAttempts.set(phone, recent);
      return false;
    }

    recent.push(now);
    phoneAttempts.set(phone, recent);
    return true;
  }

  function getProviderStats() {
    if (typeof sessionProvider?.getStats === "function") {
      return sessionProvider.getStats();
    }
    const activeSockets = sessionProvider?.sockets?.size ?? 0;
    const maxSessions = Number(process.env.MAX_SESSIONS || 1000);
    return { activeSockets, maxSessions };
  }

  const cleanupTimer = setInterval(async () => {
    const now = Date.now();

    for (const [sessionId, item] of pending.entries()) {
      if (item.expiresAt > now) continue;
      pending.delete(sessionId);

      const currentStatus = sessionProvider?.getStatus?.(sessionId);
      if (currentStatus?.status === "connected") continue;

      if (typeof sessionProvider?.closeSession === "function") {
        await sessionProvider.closeSession(sessionId, false).catch(() => {});
      } else {
        deleteSession(sessionId);
      }
    }

    for (const [phone, times] of phoneAttempts.entries()) {
      const recent = times.filter((time) => now - time < PHONE_WINDOW);
      if (recent.length) {
        phoneAttempts.set(phone, recent);
      } else {
        phoneAttempts.delete(phone);
      }
    }
  }, 60000);

  cleanupTimer.unref?.();

  router.get("/status", (_req, res) => {
    res.set("Cache-Control", "no-store");
    const stats = getProviderStats();
    res.json({
      ok: true,
      bot: process.env.BOT_NAME || "SHAHZAD MD",
      owner: process.env.OWNER_NAME || "SHAHZAD JAKHMI",
      mode: process.env.BOT_MODE || "public",
      channelUrl: process.env.CHANNEL_URL || "",
      menuImageUrl: process.env.MENU_IMAGE_URL || "",
      activeSessions: stats.activeSockets,
      maxSessions: stats.maxSessions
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

    const sessionId = `user_${phone}`;
    const alreadyExists =
      sessionProvider.sockets?.has?.(sessionId) ||
      sessionProvider.getStatus?.(sessionId)?.status === "connected";

    try {
      const pairingCode = await sessionProvider.requestPairingCode(
        sessionId,
        phone,
        handlers
      );

      if (pairingCode) {
        pending.set(sessionId, {
          expiresAt: Date.now() + PAIR_TTL
        });
      } else {
        pending.delete(sessionId);
      }

      const stats = getProviderStats();

      return res.status(200).json({
        sessionId,
        pairingCode,
        status: pairingCode ? "pairing_ready" : "already_linked",
        expiresInSeconds: pairingCode ? Math.floor(PAIR_TTL / 1000) : 0,
        activeSessions: stats.activeSockets,
        maxSessions: stats.maxSessions
      });
    } catch (err) {
      pending.delete(sessionId);

      if (!alreadyExists) {
        if (typeof sessionProvider?.closeSession === "function") {
          await sessionProvider.closeSession(sessionId, true).catch(() => {});
        } else {
          deleteSession(sessionId);
        }
      }

      console.error("[PAIRING ERROR]", err?.message || err);
      return res.status(502).json({
        error: err?.message || "Could not generate pairing code. Please try again."
      });
    }
  });

  return router;
}

module.exports = {
  createPairingRouter
};
