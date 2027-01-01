const crypto = require("crypto");
const express = require("express");
const config = require("../../config");
const { normalizePhone, sanitizeSessionId } = require("../../lib/sessionManager");
const ownerAuth = require("../middleware/auth");

const router = express.Router();
const rateBuckets = new Map();
const activeRequests = new Set();

function deriveOpaqueSessionId(phone) {
  const secret = config.sessionIdSecret || process.env.SESSION_ID_SECRET || process.env.PANEL_PASS;
  if (!secret) {
    throw new Error("SESSION_ID_SECRET or PANEL_PASS must be configured");
  }
  const digest = crypto.createHmac("sha256", secret).update(phone).digest("hex").slice(0, 20);
  return sanitizeSessionId(`s_${digest}`);
}

function allowRate(key, limit = config.phonePairLimit || 5) {
  const now = Date.now();
  const windowMs = Number(config.rateLimitWindowMs || 900000);
  const valid = (rateBuckets.get(key) || []).filter((ts) => now - ts < windowMs);
  if (valid.length >= Number(limit)) return false;
  valid.push(now);
  rateBuckets.set(key, valid);
  return true;
}

router.post("/", async (req, res) => {
  const sm = req.botState?.sessionManager;
  const ready = Boolean(req.botState?.runtime?.ready && sm && typeof sm.requestPairingCode === "function");

  if (!ready) {
    return res.status(503).json({
      ok: false,
      state: "starting",
      error: "Pairing service is still starting up. Please try again in a few seconds."
    });
  }

  const phone = normalizePhone(req.body?.phone || "");
  if (!/^\d{8,15}$/.test(phone)) {
    return res.status(400).json({
      ok: false,
      state: "failed",
      error: "Enter a valid WhatsApp number with country code."
    });
  }

  const clientIp = req.ip || req.socket?.remoteAddress || "unknown";
  if (
    !allowRate(`ip:${clientIp}`, config.rateLimitMax || 30) ||
    !allowRate(`phone:${phone}`, config.phonePairLimit || 5)
  ) {
    return res.status(429).json({
      ok: false,
      state: "failed",
      error: "Too many pairing attempts. Please try again later."
    });
  }

  let sessionId;
  try {
    sessionId = deriveOpaqueSessionId(phone);
  } catch (err) {
    return res.status(500).json({ ok: false, error: err.message });
  }

  // Never overwrite or reconnect an already registered account during a new
  // public pairing request. Existing owner and user sessions remain untouched.
  if (sm.hasSavedCreds?.(sessionId)) {
    return res.status(409).json({
      ok: false,
      sessionId,
      state: "already_linked",
      error: "This WhatsApp number already has a saved session."
    });
  }

  if (activeRequests.has(sessionId)) {
    return res.status(409).json({
      ok: false,
      sessionId,
      state: "pairing",
      error: "Pairing request already in progress for this number."
    });
  }

  activeRequests.add(sessionId);
  try {
    const pairingCode = await sm.requestPairingCode(sessionId, phone, req.botState?.handlers || {});
    const expiresInSeconds = Number(config.pairingCodeTtlSeconds || 300);
    return res.status(200).json({
      ok: true,
      sessionId,
      pairingCode,
      code: pairingCode,
      state: "pairing",
      expiresInSeconds
    });
  } catch (err) {
    const status = typeof sm.getStatus === "function" ? sm.getStatus(sessionId) : { state: "failed", hasCreds: false };
    // Only close in-memory socket; never delete saved credentials on a failed pairing attempt
    if (!status.hasCreds) {
      await sm.closeSession(sessionId, false).catch(() => {});
    }
    return res.status(502).json({
      ok: false,
      sessionId,
      state: status.state || "failed",
      statusCode: status.lastStatusCode ?? null,
      error: status.lastError || err?.message || "Connection Closed"
    });
  } finally {
    activeRequests.delete(sessionId);
  }
});

router.get("/status/:sessionId", (req, res) => {
  const sm = req.botState?.sessionManager;
  const sid = sanitizeSessionId(req.params.sessionId || "");
  if (!sm || !sid) {
    return res.status(404).json({ ok: false, error: "Session not found." });
  }
  const status = typeof sm.getStatus === "function" ? sm.getStatus(sid) : { exists: false, state: "expired" };
  return res.status(200).json({
    ok: true,
    sessionId: sid,
    state: status.state,
    hasCreds: Boolean(status.hasCreds),
    lastStatusCode: status.lastStatusCode ?? null,
    lastError: status.lastError ?? null,
    updatedAt: status.updatedAt || null
  });
});

router.delete("/:sessionId", ownerAuth, async (req, res) => {
  const sm = req.botState?.sessionManager;
  const sid = sanitizeSessionId(req.params.sessionId || "");
  if (!sm || !sid) {
    return res.status(400).json({ ok: false, error: "Invalid session ID." });
  }
  await sm.closeSession(sid, true);
  return res.status(200).json({ ok: true, sessionId: sid, state: "logged_out" });
});

module.exports = router;
