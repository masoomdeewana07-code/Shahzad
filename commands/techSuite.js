
const fs = require("fs");
const os = require("os");
const path = require("path");
const { execFile } = require("child_process");
const { performance } = require("perf_hooks");
const config = require("../config");

function formatUptime(sec = 0) {
  const s = Math.floor(sec);
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const r = s % 60;
  return `${h}h ${m}m ${r}s`;
}

function resolveFfmpeg() {
  try {
    const ffmpegStatic = require("ffmpeg-static");
    if (ffmpegStatic && fs.existsSync(ffmpegStatic)) {
      return ffmpegStatic;
    }
  } catch (_) {}

  return "ffmpeg";
}

function checkFfmpegVersion(bin) {
  return new Promise(resolve => {
    execFile(bin, ["-version"], { timeout: 8000 }, (err, stdout) => {
      if (err) {
        return resolve({ ok: false, error: err.message });
      }

      const firstLine =
        String(stdout || "").split("\n")[0] || "FFmpeg available";

      resolve({ ok: true, line: firstLine.trim() });
    });
  });
}

function listAudioAssets() {
  const dir = path.resolve(
    config.rootDir || process.cwd(),
    "assets/audio"
  );

  if (!fs.existsSync(dir)) {
    return { exists: false, dir, files: [] };
  }

  try {
    const files = fs.readdirSync(dir).filter(file =>
      /\.(mp3|ogg|opus|m4a|wav)$/i.test(file)
    );

    return { exists: true, dir, files };
  } catch (error) {
    return {
      exists: true,
      dir,
      files: [],
      error: error.message
    };
  }
}

function getCommandNames(ctx) {
  const map = ctx?.commands || ctx?.commandMap;

  if (map instanceof Map) {
    return [...map.keys()].sort();
  }

  if (map && typeof map === "object") {
    return Object.keys(map).sort();
  }

  return null;
}

module.exports = {
  name: "sysinfo",

  aliases: [
    "ping",
    "speed",
    "status",
    "envcheck",
    "apicheck",
    "ffmpegcheck",
    "audiocheck",
    "cmdlist",
    "gc"
  ],

  category: "tech",
  description: "System diagnostics, API checks, FFmpeg and audio health",

  async execute(sock, msg, ctx = {}) {
    const jid = ctx.jid || msg?.key?.remoteJid;
    if (!jid) return;

    const cmd = String(
      ctx.commandName || ctx.command || "sysinfo"
    ).toLowerCase().replace(/^\./, "");

    const argsText = String(
      ctx.argsText || (ctx.args || []).join(" ") || ""
    ).trim();

    const send = async text => {
      return sock.sendMessage(
        jid,
        { text },
        { quoted: msg }
      );
    };

    try {
      // PING / SPEED
      if (cmd === "ping" || cmd === "speed") {
        const start = performance.now();

        const sent = await sock.sendMessage(
          jid,
          { text: "⚡ Checking latency..." },
          { quoted: msg }
        );

        const rtt = Math.round(performance.now() - start);

        const result =
          `🏓 *PONG*\n\n` +
          `• Response Time: *${rtt} ms*\n` +
          `• Uptime: *${formatUptime(process.uptime())}*`;

        if (sent?.key) {
          try {
            await sock.sendMessage(jid, {
              text: result,
              edit: sent.key
            });
            return;
          } catch (_) {}
        }

        return send(result);
      }

      // ENVIRONMENT CHECK
      if (cmd === "envcheck") {
        const keys = [
          "CHANNEL_URL",
          "CHANNEL_JID",
          "MENU_DP_URL",
          "DOWNLOAD_API_URL",
          "AUDIO_API_URL",
          "VIDEO_API_URL",
          "MOVIE_API_URL",
          "AUDIO_BASE_URL"
        ];

        const lines = keys.map(key =>
          `• ${key}: ${process.env[key] ? "✅ SET" : "❌ MISSING"}`
        );

        return send(
          `🔐 *ENVIRONMENT CHECK*\n\n${lines.join("\n")}`
        );
      }

      // API CHECK
      if (cmd === "apicheck") {
        const targetUrl =
          argsText ||
          process.env.DOWNLOAD_API_URL ||
          config.downloadApiUrl ||
          "";

        if (!targetUrl) {
          return send(
            "❌ No API URL provided. Set DOWNLOAD_API_URL or provide a URL."
          );
        }

        let parsedUrl;

        try {
          parsedUrl = new URL(targetUrl);
        } catch (_) {
          return send("❌ Invalid API URL.");
        }

        if (!["http:", "https:"].includes(parsedUrl.protocol)) {
          return send("❌ Only HTTP and HTTPS URLs are supported.");
        }

        const start = performance.now();

        const response = await fetch(parsedUrl.toString(), {
          headers: {
            Accept: "application/json, */*"
          },
          signal: AbortSignal.timeout(15000)
        });

        const ms = Math.round(performance.now() - start);
        const contentType =
          response.headers.get("content-type") || "unknown";

        const body = await response.text();
        const trimmed = body.trim();

        let validJson = false;

        try {
          JSON.parse(trimmed);
          validJson = true;
        } catch (_) {}

        const looksHtml =
          /^<!doctype html/i.test(trimmed) ||
          /^<html/i.test(trimmed);

        return send(
          `🌐 *API CHECK*\n\n` +
          `• HTTP Status: *${response.status} ${response.statusText}*\n` +
          `• Response Time: *${ms} ms*\n` +
          `• Content-Type: *${contentType}*\n` +
          `• Valid JSON: *${validJson ? "YES" : "NO"}*\n` +
          `• HTML Detected: *${looksHtml ? "YES" : "NO"}*\n` +
          `• Response Size: *${Buffer.byteLength(body)} bytes*`
        );
      }

      // FFMPEG CHECK
      if (cmd === "ffmpegcheck") {
        const bin = resolveFfmpeg();
        const info = await checkFfmpegVersion(bin);

        return send(
          info.ok
            ? `🎬 *FFMPEG STATUS: OK*\n\n• Binary: ${bin}\n• Version: ${info.line}`
            : `❌ *FFMPEG STATUS: FAILED*\n\n• Binary: ${bin}\n• Error: ${info.error}`
        );
      }

      // AUDIO CHECK
      if (cmd === "audiocheck") {
        const assets = listAudioAssets();

        const dbPath = path.resolve(
          config.dataDir || "./database",
          "voices.json"
        );

        const dbExists = fs.existsSync(dbPath);

        const sample = assets.files
          .slice(0, 12)
          .map((file, index) => `${index + 1}. ${file}`)
          .join("\n");

        return send(
          `🔊 *AUDIO SYSTEM CHECK*\n\n` +
          `• Audio Directory: *${assets.exists ? "FOUND" : "MISSING"}*\n` +
          `• Audio Files: *${assets.files.length}*\n` +
          `• voices.json: *${dbExists ? "FOUND" : "MISSING"}*\n` +
          (assets.error ? `• Directory Error: ${assets.error}\n` : "") +
          (sample ? `\n*Available Audio Files:*\n${sample}` : "")
        );
      }

      // COMMAND LIST
      if (cmd === "cmdlist") {
        const names = getCommandNames(ctx);

        if (!names) {
          return send(
            "❌ Command registry is not available in the command context."
          );
        }

        return send(
          `🧩 *LOADED COMMANDS (${names.length})*\n\n` +
          names.map(name => `• .${name}`).join("\n")
        );
      }

      // GARBAGE COLLECTION
      if (cmd === "gc") {
        const before = (
          process.memoryUsage().rss / 1024 / 1024
        ).toFixed(1);

        let collected = false;

        if (typeof global.gc === "function") {
          global.gc();
          collected = true;
        }

        const after = (
          process.memoryUsage().rss / 1024 / 1024
        ).toFixed(1);

        return send(
          `🧹 *MEMORY CHECK*\n\n` +
          `• RSS Before: *${before} MB*\n` +
          `• RSS After: *${after} MB*\n` +
          `• Garbage Collection: *${collected ? "EXECUTED" : "NOT AVAILABLE"}*`
        );
      }

      // DEFAULT SYSTEM INFORMATION
      const memory = process.memoryUsage();

      const rss = (
        memory.rss / 1024 / 1024
      ).toFixed(1);

      const heap = (
        memory.heapUsed / 1024 / 1024
      ).toFixed(1);

      const totalMemory = (
        os.totalmem() / 1024 / 1024
      ).toFixed(0);

      const freeMemory = (
        os.freemem() / 1024 / 1024
      ).toFixed(0);

      return send(
        `🖥️ *SYSTEM INFORMATION*\n\n` +
        `• Bot Name: *SHAHZAD MD*\n` +
        `• Node.js: *${process.version}*\n` +
        `• Platform: *${process.platform} (${os.arch()})*\n` +
        `• Uptime: *${formatUptime(process.uptime())}*\n` +
        `• RSS Memory: *${rss} MB*\n` +
        `• Heap Used: *${heap} MB*\n` +
        `• Total Host RAM: *${totalMemory} MB*\n` +
        `• Free Host RAM: *${freeMemory} MB*\n` +
        `• Process ID: *${process.pid}*`
      );

    } catch (error) {
      console.error("[TECH SUITE ERROR]", error);

      return send(
        `❌ *TECH COMMAND FAILED*\n\n` +
        `Error: ${String(error?.message || error).slice(0, 500)}\n\n` +
        `Please check the Railway deployment logs.`
      ).catch(() => {});
    }
  }
};
