const fs = require("fs");
const os = require("os");
const path = require("path");
const { execFile } = require("child_process");
const config = require("../config");

const AUDIO_DIR = path.resolve(config.rootDir || process.cwd(), "assets/audio");
const VOICE_DB_FILE = path.resolve(config.dataDir || "./database", "voices.json");

const DEFAULT_ME_FILES = [
  "AUD-20261212-WA0031.opus",
  "AUD-20261212-WA0032.opus",
  "AUD-20261212-WA0034.opus",
  "AUD-20261221-WA0035.opus",
  "AUD-20261212-WA0036.opus",
  "AUD-20261212-WA0037.opus",
  "AUD-20261212-WA0038.opus",
  "AUD-20261212-WA0039.opus",
  "AUD-20261212-WA0040.opus",
  "AUD-20261212-WA0041.opus",
  "AUD-20261212-WA0042.opus",
  "AUD-20261212-WA0043.opus",
  "AUD-20261212-WA0044.opus",
  "AUD-20261212-WA0045.opus",
  "AUD-20261212-WA0046.opus"
];

const RESERVED_OTHER_FILES = new Set([
  "aud-20261212-wa0051.mp3",
  "aud-20261212-wa0052.mp3",
  "owner.mp3",
  "owner.opus",
  "owner.ogg",
  "lo.mp3",
  "lo.opus",
  "lo.ogg",
  "love.mp3",
  "love.opus",
  "love.ogg",
  "menu.mp3",
  "menu.opus",
  "menu.ogg"
]);

const lastSentByCategory = Object.create(null);

function getFfmpegBinary() {
  try {
    const ffmpegStatic = require("ffmpeg-static");
    if (ffmpegStatic && fs.existsSync(ffmpegStatic)) return ffmpegStatic;
  } catch {}
  return "ffmpeg";
}

function convertBufferToOpus(inputBuffer, ext = ".mp3") {
  return new Promise((resolve) => {
    const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "shahzad-ptt-"));
    const inFile = path.join(tmpDir, `in${ext || ".bin"}`);
    const outFile = path.join(tmpDir, "out.ogg");

    try {
      fs.writeFileSync(inFile, inputBuffer);
      execFile(
        getFfmpegBinary(),
        [
          "-y",
          "-i",
          inFile,
          "-vn",
          "-c:a",
          "libopus",
          "-b:a",
          "64k",
          "-vbr",
          "on",
          "-application",
          "voip",
          "-ac",
          "1",
          "-ar",
          "48000",
          outFile
        ],
        { timeout: 30000 },
        (err) => {
          try {
            if (!err && fs.existsSync(outFile)) {
              const outBuf = fs.readFileSync(outFile);
              fs.rmSync(tmpDir, { recursive: true, force: true });
              resolve(outBuf);
              return;
            }
          } catch {}
          fs.rmSync(tmpDir, { recursive: true, force: true });
          resolve(null);
        }
      );
    } catch {
      try {
        fs.rmSync(tmpDir, { recursive: true, force: true });
      } catch {}
      resolve(null);
    }
  });
}

function ensureVoiceDb() {
  fs.mkdirSync(path.dirname(VOICE_DB_FILE), { recursive: true });
  if (!fs.existsSync(VOICE_DB_FILE)) {
    const initial = {
      me: [],
      owner: ["AUD-20261212-WA0051.mp3"],
      lo: ["AUD-20261221-WA0035.opus"],
      menu: ["AUD-20261212-WA0052.mp3"]
    };
    fs.writeFileSync(VOICE_DB_FILE, JSON.stringify(initial, null, 2));
    return initial;
  }
  try {
    const parsed = JSON.parse(fs.readFileSync(VOICE_DB_FILE, "utf8"));
    return {
      me: Array.isArray(parsed.me) ? parsed.me : [],
      owner: Array.isArray(parsed.owner) ? parsed.owner : [],
      lo: Array.isArray(parsed.lo) ? parsed.lo : [],
      menu: Array.isArray(parsed.menu) ? parsed.menu : []
    };
  } catch {
    return { me: [], owner: [], lo: [], menu: [] };
  }
}

function saveVoiceDb(data) {
  fs.mkdirSync(path.dirname(VOICE_DB_FILE), { recursive: true });
  fs.writeFileSync(VOICE_DB_FILE, JSON.stringify(data, null, 2));
}

function resolveAudioSource(entry) {
  if (!entry) return null;
  const raw = String(entry).trim();
  if (/^https?:\/\//i.test(raw)) return raw;

  const baseName = path.basename(raw);
  const candidates = [
    path.join(AUDIO_DIR, baseName),
    path.join(AUDIO_DIR, "me", baseName),
    path.resolve(process.cwd(), "assets/audio", baseName),
    path.isAbsolute(raw) ? raw : path.resolve(config.rootDir || process.cwd(), raw)
  ];

  for (const candidate of candidates) {
    if (fs.existsSync(candidate)) return candidate;
  }

  const repoBase = String(process.env.AUDIO_BASE_URL || "").trim();
  if (repoBase) {
    return `${repoBase.replace(/\/+$/, "")}/${encodeURIComponent(baseName)}`;
  }
  return null;
}

function getPoolForCategory(category = "me") {
  const cat = String(category).toLowerCase() === "love" ? "lo" : String(category).toLowerCase();
  const db = ensureVoiceDb();
  const custom = db[cat] || [];

  if (cat === "me") {
    let dirFiles = [];
    try {
      if (fs.existsSync(AUDIO_DIR)) {
        dirFiles = fs
          .readdirSync(AUDIO_DIR)
          .filter(
            (f) =>
              /\.(mp3|ogg|opus|m4a|wav)$/i.test(f) &&
              !RESERVED_OTHER_FILES.has(f.toLowerCase())
          );
      }
    } catch {}
    const combined = [...new Set([...custom, ...dirFiles, ...DEFAULT_ME_FILES])];
    return combined.map(resolveAudioSource).filter(Boolean);
  }

  const defaults = {
    owner: [process.env.OWNER_AUDIO_URL, "AUD-20261212-WA0051.mp3"],
    lo: [process.env.LO_AUDIO_URL, "AUD-20261221-WA0035.opus"],
    menu: [process.env.MENU_AUDIO_URL, "AUD-20261212-WA0052.mp3"]
  };

  const combined = [...new Set([...custom, ...(defaults[cat] || [])].filter(Boolean))];
  return combined.map(resolveAudioSource).filter(Boolean);
}

function addVoiceToCategory(category, value) {
  const cat = String(category || "").toLowerCase() === "love" ? "lo" : String(category || "").toLowerCase();
  if (!["me", "owner", "lo", "menu"].includes(cat)) {
    throw new Error("Category must be me, owner, lo, or menu.");
  }
  const db = ensureVoiceDb();
  if (!db[cat].includes(value)) {
    db[cat].push(value);
    saveVoiceDb(db);
  }
  return db[cat];
}

function removeVoiceFromCategory(category, indexOrValue) {
  const cat = String(category || "").toLowerCase() === "love" ? "lo" : String(category || "").toLowerCase();
  if (!["me", "owner", "lo", "menu"].includes(cat)) {
    throw new Error("Category must be me, owner, lo, or menu.");
  }
  const db = ensureVoiceDb();
  const idx = Number(indexOrValue);
  if (Number.isInteger(idx) && idx >= 1 && idx <= db[cat].length) {
    db[cat].splice(idx - 1, 1);
  } else {
    db[cat] = db[cat].filter((x) => x !== indexOrValue);
  }
  saveVoiceDb(db);
  return db[cat];
}

function pickRandomItem(items = [], lastValue = "") {
  const clean = items.filter(Boolean);
  if (!clean.length) return null;
  if (clean.length === 1) return clean[0];
  const pool = clean.filter((x) => x !== lastValue);
  const src = pool.length ? pool : clean;
  return src[Math.floor(Math.random() * src.length)];
}

async function buildAudioPayload(source, ptt = true) {
  if (!source) return null;

  if (Buffer.isBuffer(source)) {
    const converted = ptt ? await convertBufferToOpus(source, ".ogg") : null;
    return {
      audio: converted || source,
      mimetype: converted ? "audio/ogg; codecs=opus" : "audio/mpeg",
      ptt
    };
  }

  const str = String(source).trim();

  if (/^https?:\/\//i.test(str)) {
    const isOgg = /\.(ogg|opus)(\?|$)/i.test(str);
    return {
      audio: { url: str },
      mimetype: isOgg ? "audio/ogg; codecs=opus" : "audio/mpeg",
      ptt: isOgg ? ptt : false
    };
  }

  if (fs.existsSync(str)) {
    const rawBuf = fs.readFileSync(str);
    const ext = path.extname(str).toLowerCase();
    const isOpusNative = ext === ".ogg" || ext === ".opus";

    if (isOpusNative) {
      return {
        audio: rawBuf,
        mimetype: "audio/ogg; codecs=opus",
        ptt
      };
    }

    const converted = await convertBufferToOpus(rawBuf, ext || ".mp3");
    if (converted) {
      return {
        audio: converted,
        mimetype: "audio/ogg; codecs=opus",
        ptt
      };
    }

    return {
      audio: rawBuf,
      mimetype: ext === ".m4a" ? "audio/mp4" : "audio/mpeg",
      ptt: false
    };
  }

  return null;
}

async function sendVoiceSafe(sock, jid, quoted, source, options = {}) {
  const ptt = options.ptt !== undefined ? options.ptt : true;
  if (!source || !sock || typeof sock.sendMessage !== "function") return false;

  const payload = await buildAudioPayload(source, ptt);
  if (!payload) return false;

  try {
    await sock.sendMessage(jid, payload, quoted ? { quoted } : undefined);
    return true;
  } catch (err) {
    console.error("[VOICE SEND ERROR]", err?.message || err);
    if (payload.ptt) {
      try {
        await sock.sendMessage(jid, { ...payload, ptt: false }, quoted ? { quoted } : undefined);
        return true;
      } catch (err2) {
        console.error("[VOICE FALLBACK ERROR]", err2?.message || err2);
      }
    }
    return false;
  }
}

async function sendVoicePayload(sock, jid, category = "me", quoted = null, options = {}) {
  const catKey = String(category || "me").toLowerCase();
  const pool = getPoolForCategory(catKey);
  if (!pool.length) {
    console.warn(
      `[VOICE] No files found for "${catKey}" in ${AUDIO_DIR} (AUDIO_BASE_URL=${process.env.AUDIO_BASE_URL || "none"})`
    );
    return { ok: false, reason: "VOICE_FILE_NOT_FOUND", count: 0 };
  }

  if (catKey === "me" && options.all === true) {
    let sent = 0;
    for (const src of pool) {
      const ok = await sendVoiceSafe(sock, jid, quoted, src, options);
      if (ok) sent++;
    }
    return { ok: sent > 0, count: sent };
  }

  const chosen = pickRandomItem(pool, lastSentByCategory[catKey] || "");
  const ok = await sendVoiceSafe(sock, jid, quoted, chosen, options);
  if (ok) {
    lastSentByCategory[catKey] = chosen;
  }
  return { ok, count: ok ? 1 : 0, filePath: chosen };
}

module.exports = {
  AUDIO_DIR,
  VOICE_DB_FILE,
  ensureVoiceDb,
  getPoolForCategory,
  collectFilesForKey: getPoolForCategory,
  addVoiceToCategory,
  removeVoiceFromCategory,
  pickRandomItem,
  sendVoiceSafe,
  sendVoicePayload
};
