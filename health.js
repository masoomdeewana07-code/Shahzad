const fs = require("fs");
const path = require("path");
const http = require("http");
const config = require("./config");

const ROOT_PUBLIC_DIR = path.resolve(__dirname, "public");
const WEB_PUBLIC_DIR = path.resolve(__dirname, "web", "public");
const MAX_BODY_BYTES = 64 * 1024;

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
let activeServer = null;
const phoneAttempts = new Map();

function getPublicDir() {
  if (config.publicDir) {
    const customDir = path.resolve(__dirname, config.publicDir);
    if (fs.existsSync(path.join(customDir, "index.html"))) {
      return customDir;
    }
  }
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

function getSessionManager() {
  return boundManager;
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
    maxSessions: config.maxSessions
  };
}

function allowPhoneAttempt(phone) {
  const now = Date.now();
  const recent = (phoneAttempts.get(phone) || []).filter(
    (ts) => now - ts < config.rateLimitWindowMs
  );
  if (recent.length >= config.phonePairLimit) {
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

  if (req.method === "HEAD") {
    res.end();
    return true;
  }

  fs.createReadStream(resolved).pipe(res);
  return true;
}

async function handlePairRequest(req, res) {
  if (!boundManager || typeof boundManager.requestPairingCode !== "function") {
    return sendJson(res, 503, {
      ok: false,
      error: "Pairing service is still starting up. Please try again in a few seconds."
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
      error: "Enter a valid WhatsApp number with country code (8 to 15 digits, no + or spaces)."
    });
  }

  if (!allowPhoneAttempt(phone)) {
    return sendJson(res, 429, {
      ok: false,
      error: "Too many pairing attempts for this number. Please wait and try again."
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
      pairingCode: pairingCode || null,
      status: pairingCode ? "pairing_ready" : "already_linked",
      expiresInSeconds: pairingCode ? config.pairingCodeTtlSeconds : 0,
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

function startHealthServer(port = config.port) {
  if (activeServer) return activeServer;

  const cleanupInterval = setInterval(() => {
    const now = Date.now();
    for (const [phone, times] of phoneAttempts.entries()) {
      const recent = times.filter((ts) => now - ts < config.rateLimitWindowMs);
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
          bot: config.botName,
          owner: config.ownerName,
          timezone: config.timezone,
          uptime: process.uptime(),
          activeSessions: stats.activeSockets,
          maxSessions: stats.maxSessions,
          publicDir: path.relative(process.cwd(), getPublicDir())
        });
      }

      if (req.method === "GET" && pathname === "/api/status") {
        const stats = getStats();
        return sendJson(res, 200, {
          ok: true,
          bot: config.botName,
          owner: config.ownerName,
          contact: config.ownerContact,
          botNumber: config.botNumber,
          prefix: config.prefix,
          mode: config.botMode,
          timezone: config.timezone,
          channelName: config.channelName,
          channelJid: config.channelJid,
          channelUrl: config.channelUrl,
          menuImageUrl: config.menuImageUrl,
          pairingReady: Boolean(boundManager),
          activeSessions: stats.activeSockets,
          maxSessions: stats.maxSessions
        });
      }

      if (req.method === "POST" && pathname === "/api/pair") {
        return await handlePairRequest(req, res);
      }

      if (req.method === "GET" && pathname.startsWith("/api/session/")) {
        const requestedId = decodeURIComponent(pathname.replace("/api/session/", "")).trim();
        if (!/^user_[1-9]\d{7,14}$/.test(requestedId)) {
          return sendJson(res, 400, { ok: false, error: "Invalid session ID." });
        }
        const status = boundManager?.getStatus?.(requestedId) || { status: "unknown" };
        return sendJson(res, 200, { ok: true, sessionId: requestedId, status: status.status });
      }

      if (req.method === "GET" || req.method === "HEAD") {
        if (serveStaticFile(req, res, pathname)) return;

        if (pathname === "/") {
          const stats = getStats();
          return sendJson(res, 200, {
            ok: true,
            bot: config.botName,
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
    console.log(`[SERVER] ${config.botName} listening on port ${port}`);
    console.log(`[SERVER] Serving static files from: ${getPublicDir()}`);
  });

  activeServer = server;
  return server;
}

module.exports = {
  startHealthServer,
  attachSessionManager,
  getSessionManager,
  getPublicDir
};
