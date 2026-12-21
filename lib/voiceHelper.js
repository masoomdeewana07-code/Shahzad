const fs = require("fs");
const path = require("path");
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

  const localCandidate = path.join(AUDIO_DIR, path.basename(raw));
  if (fs.existsSync(localCandidate)) return localCandidate;

  const relCandidate = path.isAbsolute(raw) ? raw : path.resolve(config.rootDir || process.cwd(), raw);
  if (fs.existsSync(relCandidate)) return relCandidate;

  const repoBase = process.env.AUDIO_BASE_URL || "";
  if (repoBase) {
    return `${repoBase.replace(/\/+$/, "")}/${encodeURIComponent(path.basename(raw))}`;
  }
  return null;
}

function getPoolForCategory(category = "me") {
  const cat = String(category).toLowerCase();
  const db = ensureVoiceDb();
  const custom = db[cat] || [];

  if (cat === "me") {
    let dirFiles = [];
    try {
      if (fs.existsSync(AUDIO_DIR)) {
        dirFiles = fs
          .readdirSync(AUDIO_DIR)
          .filter((f) => /\.(mp3|ogg|opus|m4a|wav)$/i.test(f) && !["owner.mp3", "lo.mp3", "menu.mp3"].includes(f.toLowerCase()));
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
  const cat = String(category || "").toLowerCase();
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
  const cat = String(category || "").toLowerCase();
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

function buildAudioPayload(source, ptt = true) {
  if (!source) return null;
  if (Buffer.isBuffer(source)) {
    return { audio: source, mimetype: "audio/ogg; codecs=opus", ptt };
  }
  const str = String(source).trim();
  if (/^https?:\/\//i.test(str)) {
    const isOgg = /\.(ogg|opus)(\?|$)/i.test(str);
    return {
      audio: { url: str },
      mimetype: isOgg ? "audio/ogg; codecs=opus" : "audio/mpeg",
      ptt
    };
  }
  if (fs.existsSync(str)) {
    const isOgg = /\.(ogg|opus)$/i.test(str);
    return {
      audio: fs.readFileSync(str),
      mimetype: isOgg ? "audio/ogg; codecs=opus" : "audio/mpeg",
      ptt
    };
  }
  return null;
}

async function sendVoiceSafe(sock, jid, quoted, source, options = {}) {
  const payload = buildAudioPayload(source, options.ptt !== undefined ? options.ptt : true);
  if (!payload || !sock || typeof sock.sendMessage !== "function") return false;
  try {
    await sock.sendMessage(jid, payload, quoted ? { quoted } : undefined);
    return true;
  } catch (err) {
    console.error("[VOICE SEND ERROR]", err?.message || err);
    return false;
  }
}

module.exports = {
  AUDIO_DIR,
  VOICE_DB_FILE,
  ensureVoiceDb,
  getPoolForCategory,
  addVoiceToCategory,
  removeVoiceFromCategory,
  pickRandomItem,
  sendVoiceSafe
};
