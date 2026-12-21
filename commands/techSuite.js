const fs = require("fs");
const os = require("os");
const path = require("path");
const { execFile } = require("child_process");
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
    if (ffmpegStatic && fs.existsSync(ffmpegStatic)) return ffmpegStatic;
  } catch {}
  return "ffmpeg";
}

function checkFfmpegVersion(bin) {
  return new Promise((resolve) => {
    execFile(bin, ["-version"], { timeout: 8000 }, (err, stdout) => {
      if (err) return resolve({ ok: false, error: err.message });
      const firstLine = String(stdout || "").split("\n")[0] || "ffmpeg ok";
      resolve({ ok: true, line: firstLine.trim() });
    });
  });
}

function listAudioAssets() {
  const dir = path.resolve(config.rootDir || process.cwd(), "assets/audio");
  if (!fs.existsSync(dir)) return { exists: false, dir, files: [] };
  const files = fs
    .readdirSync(dir)
    .filter((f) => /\.(mp3|ogg|opus|m4a|wav)$/i.test(f));
  return { exists: true, dir, files };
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
  description: "Technical diagnostics, API/env checks, ffmpeg and audio health commands",

  async execute(sock, msg, ctx = {}) {
    const jid = ctx?.jid || msg?.key?.remoteJid;
    if (!jid) return;

    const cmd = String(ctx?.commandName || ctx?.command || "sysinfo").toLowerCase();
    const argsText = String(ctx?.argsText || "").trim();

    if (cmd === "ping" || cmd === "speed") {
      const msgTs = Number(msg?.messageTimestamp || 0) * 1000;
      const now = Date.now();
      const start = performance.now();
      const sent = await sock.sendMessage(jid, { text: "⚡ Checking latency..." }, { quoted: msg });
      const rtt = Math.round(performance.now() - start);
      const drift = msgTs ? Math.max(0, now - msgTs) : 0;

      await sock.sendMessage(jid, {
        text: `🏓 *PONG*\n• RTT: *${rtt} ms*\n• Clock/Queue Delta: *${drift} ms*\n• Uptime: *${formatUptime(process.uptime())}*`,
        edit: sent?.key
      }).catch(async () => {
        await sock.sendMessage(jid, { text: `🏓 RTT: *${rtt} ms* | Uptime: *${formatUptime(process.uptime())}*` }, { quoted: msg });
      });
      return;
    }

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
      const lines = keys.map((k) => `• ${k}: ${process.env[k] ? "✅ SET" : "❌ MISSING"}`);
      await sock.sendMessage(jid, { text: `🔐 *ENV CHECK*\n\n${lines.join("\n")}` }, { quoted: msg });
      return;
    }

    if (cmd === "apicheck") {
      const targetUrl = argsText || process.env.DOWNLOAD_API_URL || config.downloadApiUrl || "";
      if (!targetUrl) {
        await sock.sendMessage(jid, { text: "Koi URL do ya `DOWNLOAD_API_URL` set karo." }, { quoted: msg });
        return;
      }

      const t0 = performance.now();
      try {
        const res = await fetch(targetUrl, {
          headers: { Accept: "application/json, */*" },
          signal: AbortSignal.timeout(15000)
        });
        const ms = Math.round(performance.now() - t0);
        const ct = res.headers.get("content-type") || "unknown";
        const body = await res.text();
        const trimmed = body.trim();
        const looksHtml =
          trimmed.startsWith("<!DOCTYPE") ||
          trimmed.startsWith("<!doctype") ||
          trimmed.startsWith("<html");

        let isJson = false;
        try {
          JSON.parse(trimmed);
          isJson = true;
        } catch {}

        await sock.sendMessage(
          jid,
          {
            text:
              `🌐 *API CHECK*\n` +
              `• Status: *${res.status} ${res.statusText}*\n` +
              `• Latency: *${ms} ms*\n` +
              `• Content-Type: *${ct}*\n` +
              `• Valid JSON: *${isJson ? "YES" : "NO"}*\n` +
              `• HTML Page Detected: *${looksHtml ? "YES (bad endpoint)" : "NO"}*\n` +
              `• Bytes: *${Buffer.byteLength(body)}*`
          },
          { quoted: msg }
        );
      } catch (err) {
        await sock.sendMessage(jid, { text: `❌ API check failed: ${err?.message || err}` }, { quoted: msg });
      }
      return;
    }

    if (cmd === "ffmpegcheck") {
      const bin = resolveFfmpeg();
      const info = await checkFfmpegVersion(bin);
      await sock.sendMessage(
        jid,
        {
          text: info.ok
            ? `🎬 *FFMPEG OK*\n• Binary: \`${bin}\`\n• Info: ${info.line}`
            : `❌ *FFMPEG FAILED*\n• Binary: \`${bin}\`\n• Error: ${info.error}`
        },
        { quoted: msg }
      );
      return;
    }

    if (cmd === "audiocheck") {
      const assets = listAudioAssets();
      const dbPath = path.resolve(config.dataDir || "./database", "voices.json");
      const dbExists = fs.existsSync(dbPath);
      const sample = assets.files.slice(0, 12).map((f, i) => `${i + 1}. ${f}`).join("\n");

      await sock.sendMessage(
        jid,
        {
          text:
            `🔊 *AUDIO CHECK*\n` +
            `• Dir Exists: *${assets.exists ? "YES" : "NO"}*\n` +
            `• Files Count: *${assets.files.length}*\n` +
            `• voices.json: *${dbExists ? "YES" : "NO"}*\n` +
            (sample ? `\n${sample}` : "")
        },
        { quoted: msg }
      );
      return;
    }

    if (cmd === "cmdlist") {
      const map = ctx?.commands || ctx?.commandMap;
      if (map && typeof map.size === "number") {
        const names = [...map.keys()].sort();
        await sock.sendMessage(
          jid,
          { text: `🧩 *LOADED COMMANDS (${names.length})*\n\n${names.map((n) => `• .${n}`).join("\n")}` },
          { quoted: msg }
        );
      } else {
        await sock.sendMessage(jid, { text: "Command registry `ctx.commands` mein pass nahi hui." }, { quoted: msg });
      }
      return;
    }

    if (cmd === "gc") {
      const before = (process.memoryUsage().rss / 1024 / 1024).toFixed(1);
      if (typeof global.gc === "function") global.gc();
      const after = (process.memoryUsage().rss / 1024 / 1024).toFixed(1);
      await sock.sendMessage(
        jid,
        { text: `🧹 *MEMORY GC*\n• RSS Before: ${before} MB\n• RSS After: ${after} MB` },
        { quoted: msg }
      );
      return;
    }

    // Default: sysinfo / status
    const mem = process.memoryUsage();
    const rss = (mem.rss / 1024 / 1024).toFixed(1);
    const heap = (mem.heapUsed / 1024 / 1024).toFixed(1);
    const totalMem = (os.totalmem() / 1024 / 1024).toFixed(0);

    await sock.sendMessage(
      jid,
      {
        text:
          `🖥️ *SYSTEM INFO*\n` +
          `• Node: *${process.version}*\n` +
          `• Platform: *${process.platform} (${os.arch()})*\n` +
          `• Uptime: *${formatUptime(process.uptime())}*\n` +
          `• RSS / Heap: *${rss} MB / ${heap} MB*\n` +
          `• Host RAM: *${totalMem} MB*\n` +
          `• PID: *${process.pid}*`
      },
      { quoted: msg }
    );
  }
};
