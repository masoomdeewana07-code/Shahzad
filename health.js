const fs = require("fs");
const path = require("path");
const http = require("http");

const ROOT_PUBLIC_DIR = path.resolve(__dirname, "public");
const WEB_PUBLIC_DIR = path.resolve(__dirname, "web", "public");
const MAX_BODY_BYTES = 64 * 1024;
const MAX_SESSIONS = Math.max(1, Number(process.env.MAX_SESSIONS || 1000));

const MIME_TYPES = {
  ".html": "text/html; charset=utf-8",
  ".js": "application/javascript; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".webp": "image/webp",
  ".svg": "image/svg+xml",
  ".ico": "image/x-icon"
};

let boundManager = null;
let boundHandlers = {};
const phoneAttempts = new Map();
const PHONE_WINDOW_MS = Number(process.env.RATE_LIMIT_WINDOW_MS || 15 * 60 * 1000);
const PHONE_MAX_ATTEMPTS = Number(process.env.PHONE_PAIR_LIMIT || 5);

function getPublicDir() {
  if (fs.existsSync(path.join(WEB_PUBLIC_DIR, "index.html"))) {
    return WEB_PUBLIC_DIR;
  }
  if (fs.existsSync(path.join(ROOT_PUBLIC_DIR, "index.html"))) {
    return ROOT_PUBLIC_DIR;
  }
  if (fs.existsSync(WEB_PUBLIC_DIR)) {
    return WEB_PUBLIC_DIR;
  }
  return ROOT_PUBLIC_DIR;
}

function attachSessionManager(manager, handlers = {}) {
  if (manager) boundManager = manager;
  if (handlers && typeof handlers === "object") {
    boundHandlers = { ...boundHandlers, ...handlers };
  }
}

function sendJson(res, statusCode, payload) {
  const body = JSON.stringify(payload);
  res.writeHead(statusCode, {
    "Content-Type": "application/json; charset=utf-8",
    "Content-Length": Buffer.byteLength(body),
    "Cache-Control": "no-store",
    "X-Content-Type-Options": "nosniff"
  });
  res.end(body);
}

function getStats() {
  if (typeof boundManager?.getStats === "function") {
    return boundManager.getStats();
  }
  return {
    activeSockets: boundManager?.sockets?.size ?? 0,
    maxSessions: MAX_SESSIONS
  };
}

function allowPhoneAttempt(phone) {
  const now = Date.now();
  const recent = (phoneAttempts.get(phone) || []).filter(
    (ts) => now - ts < PHONE_WINDOW_MS
  );
  if (recent.length >= PHONE_MAX_ATTEMPTS) {
    phoneAttempts.set(phone, recent);
    return false;
  }
  recent.push(now);
  phoneAttempts.set(phone, recent);
  return true;
}

function readJsonBody(req) {
  return new Promise((resolve, reject) => {
    let size = 0;
    const chunks = [];

    req.on("data", (chunk) => {
      size += chunk.length;
      if (size > MAX_BODY_BYTES) {
        reject(new Error("Request body too large"));
        req.destroy();
        return;
      }
      chunks.push(chunk);
    });

    req.on("end", () => {
      if (!chunks.length) return resolve({});
      try {
        resolve(JSON.parse(Buffer.concat(chunks).toString("utf8")));
      } catch (_) {
        reject(new Error("Invalid JSON body"));
      }
    });

    req.on("error", reject);
  });
}

function serveStaticFile(req, res, pathname) {
  const publicDir = getPublicDir();
  const relative = pathname === "/" ? "index.html" : pathname.replace(/^\/+/, "");
  const resolved = path.resolve(publicDir, relative);

  if (!resolved.startsWith(publicDir + path.sep) && resolved !== publicDir) {
    return sendJson(res, 403, { ok: false, error: "Forbidden" });
  }

  if (!fs.existsSync(resolved) || !fs.statSync(resolved).isFile()) {
    return false;
  }

  const ext = path.extname(resolved).toLowerCase();
  const contentType = MIME_TYPES[ext] || "application/octet-stream";

  res.writeHead(200, {
    "Content-Type": contentType,
    "Cache-Control": ext === ".html" ? "no-store" : "public, max-age=300",
    "X-Content-Type-Options": "nosniff"
  });
  fs.createReadStream(resolved).pipe(res);
  return true;
}

async function handlePairRequest(req, res) {
  if (!boundManager || typeof boundManager.requestPairingCode !== "function") {
    return sendJson(res, 503, {
      ok: false,
      error: "Pairing service is still starting up. Please try again."
    });
  }

  let body;
  try {
    body = await readJsonBody(req);
  } catch (err) {
    return sendJson(res, 400, { ok: false, error: err.message });
  }

  const phone = String(body?.phone || "").replace(/\D/g, "");
  if (!/^[1-9]\d{7,14}$/.test(phone)) {
    return sendJson(res, 400, {
      ok: false,
      error: "Enter a valid WhatsApp number with country code (8 to 15 digits)."
    });
  }

  if (!allowPhoneAttempt(phone)) {
    return sendJson(res, 429, {
      ok: false,
      error: "Too many pairing attempts for this number. Try again later."
    });
  }

  const sessionId = `user_${phone}`;
  const existed =
    boundManager.sockets?.has?.(sessionId) ||
    boundManager.getStatus?.(sessionId)?.status === "connected";

  try {
    const pairingCode = await boundManager.requestPairingCode(
      sessionId,
      phone,
      boundHandlers
    );
    const stats = getStats();

    return sendJson(res, 200, {
      ok: true,
      sessionId,
      pairingCode,
      status: pairingCode ? "pairing_ready" : "already_linked",
      expiresInSeconds: pairingCode ? 300 : 0,
      activeSessions: stats.activeSockets,
      maxSessions: stats.maxSessions
    });
  } catch (err) {
    if (!existed && typeof boundManager.closeSession === "function") {
      await boundManager.closeSession(sessionId, true).catch(() => {});
    }
    console.error("[HEALTH PAIR ERROR]", err?.message || err);
    return sendJson(res, 502, {
      ok: false,
      error: err?.message || "Could not generate pairing code."
    });
  }
}

function startHealthServer(port = Number(process.env.PORT || 8080)) {
  const cleanupInterval = setInterval(() => {
    const now = Date.now();
    for (const [phone, times] of phoneAttempts.entries()) {
      const recent = times.filter((ts) => now - ts < PHONE_WINDOW_MS);
      if (recent.length) phoneAttempts.set(phone, recent);
      else phoneAttempts.delete(phone);
    }
  }, 60000);
  cleanupInterval.unref?.();

  const server = http.createServer(async (req, res) => {
    try {
      const url = new URL(req.url || "/", `http://${req.headers.host || "localhost"}`);
      const pathname = url.pathname;

      if (req.method === "GET" && pathname === "/health") {
        const stats = getStats();
        return sendJson(res, 200, {
          ok: true,
          bot: process.env.BOT_NAME || "SHAHZAD MD",
          uptime: process.uptime(),
          activeSessions: stats.activeSockets,
          maxSessions: stats.maxSessions
        });
      }

      if (req.method === "GET" && pathname === "/api/status") {
        const stats = getStats();
        return sendJson(res, 200, {
          ok: true,
          bot: process.env.BOT_NAME || "SHAHZAD MD",
          owner: process.env.OWNER_NAME || "SHAHZAD JAKHMI",
          mode: process.env.BOT_MODE || "public",
          channelUrl: process.env.CHANNEL_URL || "",
          menuImageUrl: process.env.MENU_IMAGE_URL || "",
          activeSessions: stats.activeSockets,
          maxSessions: stats.maxSessions
        });
      }

      if (req.method === "POST" && pathname === "/api/pair") {
        return await handlePairRequest(req, res);
      }

      if (req.method === "GET" || req.method === "HEAD") {
        if (serveStaticFile(req, res, pathname)) return;

        if (pathname === "/") {
          const stats = getStats();
          return sendJson(res, 200, {
            ok: true,
            bot: "SHAHZAD MD",
            uptime: process.uptime(),
            activeSessions: stats.activeSockets,
            maxSessions: stats.maxSessions,
            note: "web/public/index.html or public/index.html not found"
          });
        }
      }

      return sendJson(res, 404, { ok: false, error: "Not found" });
    } catch (err) {
      console.error("[HTTP SERVER ERROR]", err?.message || err);
      if (!res.headersSent) {
        sendJson(res, 500, { ok: false, error: "Internal server error" });
      }
    }
  });

  server.on("error", (err) => {
    console.error("[HEALTH SERVER ERROR]", err?.message || err);
  });

  server.listen(port, "0.0.0.0", () => {
    console.log(`Health & Portal server listening on port ${port}`);
  });

  return server;
}

module.exports = {
  startHealthServer,
  attachSessionManager
};
