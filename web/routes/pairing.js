const crypto = require("crypto");
const express = require("express");
const config = require("../../config");
const { normalizePhone, sanitizeSessionId } = require("../../lib/sessionManager");

const router = express.Router();
const rateBuckets = new Map();

function makeOpaqueSessionId(phone) {
  const secret = config.sessionIdSecret || process.env.RAILWAY_PROJECT_ID || "shahzad-md-fallback";
  const digest = crypto.createHmac("sha256", secret).update(phone).digest("hex").slice(0, 16);
  return sanitizeSessionId(`u_${digest}`);
}

function checkRateLimit(key) {
  const now = Date.now();
  const windowMs = config.rateLimitWindowMs || 60000;
  const maxReq = config.phonePairLimit || 3;
  const hits = (rateBuckets.get(key) || []).filter((t) => now - t < windowMs);
  if (hits.length >= maxReq) return false;
  hits.push(now);
  rateBuckets.set(key, hits);
  return true;
}

router.post("/", async (req, res) => {
  const sm = req.botState?.sessionManager;
  const ready = Boolean(req.botState?.runtime?.ready && sm && typeof sm.requestPairingCode === "function");

  if (!ready) {
    return res.status(503).json({
      ok: false,
      error: "Pairing service is still starting up. Please try again in a few seconds."
    });
  }

  const phone = normalizePhone(req.body?.phone || "");
  if (!/^\d{10,15}$/.test(phone)) {
    return res.status(400).json({ ok: false, error: "Invalid WhatsApp number format." });
  }

  if (!checkRateLimit(`${req.ip}:${phone}`)) {
    return res.status(429).json({ ok: false, error: "Too many pairing attempts. Try again shortly." });
  }

  const sessionId = makeOpaqueSessionId(phone);

  try {
    if (typeof sm.createSocket === "function") {
      await sm.createSocket(sessionId, req.botState.handlers || {});
    }
    const code = await sm.requestPairingCode(sessionId, phone);
    return res.status(200).json({
      ok: true,
      sessionId,
      code,
      expiresInSeconds: config.pairingCodeTtlSeconds || 120
    });
  } catch (err) {
    if (typeof sm.closeSession === "function") {
      await sm.closeSession(sessionId, { removeAuth: false }).catch(() => {});
    }
    return res.status(500).json({ ok: false, error: err?.message || "Failed to generate pairing code." });
  }
});

router.get("/status/:sessionId", (req, res) => {
  const sm = req.botState?.sessionManager;
  const sid = sanitizeSessionId(req.params.sessionId || "");
  if (!sm || !sid) return res.status(404).json({ ok: false, error: "Session not found." });

  const status = typeof sm.getStatus === "function" ? sm.getStatus(sid) : { exists: false };
  return res.status(200).json({ ok: true, sessionId: sid, status });
});

router.delete("/:sessionId", async (req, res) => {
  const sm = req.botState?.sessionManager;
  const sid = sanitizeSessionId(req.params.sessionId || "");
  if (!sm || typeof sm.closeSession !== "function") {
    return res.status(503).json({ ok: false, error: "Session manager unavailable." });
  }
  await sm.closeSession(sid, { removeAuth: true });
  return res.status(200).json({ ok: true, sessionId: sid, closed: true });
});

module.exports = router;
