
const fs = require("fs");
const os = require("os");
const path = require("path");
const { execFile } = require("child_process");
const config = require("../config");

const ROOT_DIR = path.resolve(config.rootDir || path.join(__dirname, ".."));

const AUDIO_DIR = path.resolve(ROOT_DIR, "assets/audio");
const ME_DIR = path.join(AUDIO_DIR, "me");

const DATA_DIR = path.isAbsolute(config.dataDir || "")
  ? path.resolve(config.dataDir)
  : path.resolve(ROOT_DIR, config.dataDir || "database");

const VOICE_DB_FILE = path.join(DATA_DIR, "voices.json");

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
  "aud-20261212-wa0109.mp3",
  "aud-20261212-wa0110.mp3",
  "aud-20261213-wa0069.mp3",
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

function ensureDirectories() {
  fs.mkdirSync(AUDIO_DIR, { recursive: true });
  fs.mkdirSync(ME_DIR, { recursive: true });
  fs.mkdirSync(DATA_DIR, { recursive: true });
}

function getFfmpegBinary() {
  try {
    const ffmpegStatic = require("ffmpeg-static");

    if (ffmpegStatic && fs.existsSync(ffmpegStatic)) {
      return ffmpegStatic;
    }
  } catch (error) {
    console.warn("[VOICE] ffmpeg-static unavailable.");
  }

  return "ffmpeg";
}

function convertBufferToOpus(inputBuffer, ext = ".mp3") {
  return new Promise((resolve) => {
    let tmpDir;

    try {
      tmpDir = fs.mkdtempSync(
        path.join(os.tmpdir(), "shahzad-ptt-")
      );

      const safeExt = /^\.[a-z0-9]+$/i.test(ext)
        ? ext
        : ".bin";

      const inFile = path.join(tmpDir, `in${safeExt}`);
      const outFile = path.join(tmpDir, "out.ogg");

      fs.writeFileSync(inFile, inputBuffer);

      execFile(
        getFfmpegBinary(),
        [
          "-y",
          "-i", inFile,
          "-vn",
          "-c:a", "libopus",
          "-b:a", "64k",
          "-vbr", "on",
          "-application", "voip",
          "-ac", "1",
          "-ar", "48000",
          outFile
        ],
        { timeout: 30000 },
        (err) => {
          try {
            if (!err && fs.existsSync(outFile)) {
              const output = fs.readFileSync(outFile);

              fs.rmSync(tmpDir, {
                recursive: true,
                force: true
              });

              resolve(output);
              return;
            }

            if (err) {
              console.error("[VOICE FFMPEG ERROR]", err.message);
            }
          } catch (error) {
            console.error("[VOICE CONVERT ERROR]", error.message);
          }

          try {
            fs.rmSync(tmpDir, {
              recursive: true,
              force: true
            });
          } catch {}

          resolve(null);
        }
      );
    } catch (error) {
      console.error("[VOICE CONVERT ERROR]", error.message);

      if (tmpDir) {
        try {
          fs.rmSync(tmpDir, {
            recursive: true,
            force: true
          });
        } catch {}
      }

      resolve(null);
    }
  });
}

function emptyVoiceDb() {
  return {
    me: [],
    owner: ["AUD-20261212-WA0051.mp3"],
    lo: ["AUD-20261221-WA0035.opus"],
    menu: ["AUD-20261212-WA0052.mp3"]
  };
}

function ensureVoiceDb() {
  ensureDirectories();

  if (!fs.existsSync(VOICE_DB_FILE)) {
    const initial = emptyVoiceDb();

    saveVoiceDb(initial);
    return initial;
  }

  try {
    const parsed = JSON.parse(
      fs.readFileSync(VOICE_DB_FILE, "utf8")
    );

    return {
      ...parsed,
      me: Array.isArray(parsed.me) ? parsed.me : [],
      owner: Array.isArray(parsed.owner) ? parsed.owner : [],
      lo: Array.isArray(parsed.lo) ? parsed.lo : [],
      menu: Array.isArray(parsed.menu) ? parsed.menu : []
    };
  } catch (error) {
    console.error("[VOICE DB ERROR]", error.message);
    return emptyVoiceDb();
  }
}

function saveVoiceDb(data) {
  ensureDirectories();

  fs.writeFileSync(
    VOICE_DB_FILE,
    JSON.stringify(data, null, 2)
  );
}

function resolveAudioSource(entry) {
  if (!entry) return null;

  const raw = String(entry).trim();

  if (/^https?:\/\//i.test(raw)) {
    return raw;
  }

  const baseName = path.basename(raw);

  const candidates = [
    path.join(AUDIO_DIR, baseName),
    path.join(ME_DIR, baseName),
    path.isAbsolute(raw)
      ? raw
      : path.resolve(ROOT_DIR, raw)
  ];

  for (const candidate of candidates) {
    try {
      if (
        fs.existsSync(candidate) &&
        fs.statSync(candidate).isFile()
      ) {
        return candidate;
      }
    } catch {}
  }

  const repoBase = String(
    process.env.AUDIO_BASE_URL || ""
  ).trim();

  if (repoBase) {
    return `${repoBase.replace(/\/+$/, "")}/${encodeURIComponent(baseName)}`;
  }

  return null;
}

function getMePool(db) {
  const files = [];

  // Only scan the dedicated ME folder.
  try {
    if (fs.existsSync(ME_DIR)) {
      for (const file of fs.readdirSync(ME_DIR)) {
        const fullPath = path.join(ME_DIR, file);

        try {
          if (
            fs.statSync(fullPath).isFile() &&
            /\.(mp3|ogg|opus|m4a|wav)$/i.test(file)
          ) {
            files.push(fullPath);
          }
        } catch {}
      }
    }
  } catch (error) {
    console.error("[VOICE ME SCAN ERROR]", error.message);
  }

  // Root-folder defaults are limited to the known ME filenames.
  for (const file of DEFAULT_ME_FILES) {
    const fullPath = path.join(AUDIO_DIR, file);

    try {
      if (
        fs.existsSync(fullPath) &&
        fs.statSync(fullPath).isFile()
      ) {
        files.push(fullPath);
      }
    } catch {}
  }

  // Add user-registered ME entries.
  for (const entry of db.me || []) {
    const resolved = resolveAudioSource(entry);

    if (!resolved) continue;

    const name = path.basename(resolved).toLowerCase();

    if (RESERVED_OTHER_FILES.has(name)) continue;

    files.push(resolved);
  }

  return [...new Set(files)];
}

function getPoolForCategory(category = "me") {
  const requested = String(category).trim().toLowerCase();

  const cat = requested === "love"
    ? "lo"
    : requested;

  if (!["me", "owner", "lo", "menu"].includes(cat)) {
    return [];
  }

  const db = ensureVoiceDb();

  if (cat === "me") {
    return getMePool(db);
  }

  const defaults = {
    owner: [
      process.env.OWNER_AUDIO_URL,
      "AUD-20261212-WA0051.mp3"
    ],
    lo: [
      process.env.LO_AUDIO_URL,
      "AUD-20261221-WA0035.opus"
    ],
    menu: [
      process.env.MENU_AUDIO_URL,
      "AUD-20261212-WA0052.mp3"
    ]
  };

  const combined = [
    ...(db[cat] || []),
    ...(defaults[cat] || [])
  ].filter(Boolean);

  return [...new Set(combined)]
    .map(resolveAudioSource)
    .filter(Boolean);
}

function addVoiceToCategory(category, value) {
  const requested = String(category || "").toLowerCase();
  const cat = requested === "love" ? "lo" : requested;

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
  const requested = String(category || "").toLowerCase();
  const cat = requested === "love" ? "lo" : requested;

  if (!["me", "owner", "lo", "menu"].includes(cat)) {
    throw new Error("Category must be me, owner, lo, or menu.");
  }

  const db = ensureVoiceDb();
  const idx = Number(indexOrValue);

  if (
    Number.isInteger(idx) &&
    idx >= 1 &&
    idx <= db[cat].length
  ) {
    db[cat].splice(idx - 1, 1);
  } else {
    db[cat] = db[cat].filter(
      item => item !== indexOrValue
    );
  }

  saveVoiceDb(db);
  return db[cat];
}

function pickRandomItem(items = [], lastValue = "") {
  const clean = items.filter(Boolean);

  if (!clean.length) return null;

  const pool = clean.length > 1
    ? clean.filter(item => item !== lastValue)
    : clean;

  const source = pool.length ? pool : clean;

  return source[Math.floor(Math.random() * source.length)];
}

async function buildAudioPayload(source, ptt = true) {
  if (!source) return null;

  if (Buffer.isBuffer(source)) {
    const converted = ptt
      ? await convertBufferToOpus(source, ".ogg")
      : null;

    return {
      audio: converted || source,
      mimetype: converted
        ? "audio/ogg; codecs=opus"
        : "audio/mpeg",
      ptt: Boolean(converted && ptt)
    };
  }

  const str = String(source).trim();

  if (/^https?:\/\//i.test(str)) {
    const cleanUrl = str.split("?")[0];
    const isOgg = /\.(ogg|opus)$/i.test(cleanUrl);

    return {
      audio: { url: str },
      mimetype: isOgg
        ? "audio/ogg; codecs=opus"
        : "audio/mpeg",
      ptt: isOgg ? Boolean(ptt) : false
    };
  }

  if (!fs.existsSync(str)) {
    return null;
  }

  const rawBuffer = fs.readFileSync(str);

  if (!rawBuffer.length) {
    return null;
  }

  const ext = path.extname(str).toLowerCase();

  const isNativeOpus = (
    ext === ".ogg" ||
    ext === ".opus"
  );

  if (isNativeOpus) {
    return {
      audio: rawBuffer,
      mimetype: "audio/ogg; codecs=opus",
      ptt: Boolean(ptt)
    };
  }

  const converted = await convertBufferToOpus(
    rawBuffer,
    ext || ".mp3"
  );

  if (converted) {
    return {
      audio: converted,
      mimetype: "audio/ogg; codecs=opus",
      ptt: Boolean(ptt)
    };
  }

  return {
    audio: rawBuffer,
    mimetype: ext === ".m4a"
      ? "audio/mp4"
      : "audio/mpeg",
    ptt: false
  };
}

async function sendVoiceSafe(
  sock,
  jid,
  quoted,
  source,
  options = {}
) {
  const ptt = options.ptt !== undefined
    ? options.ptt
    : true;

  if (
    !source ||
    !sock ||
    !jid ||
    typeof sock.sendMessage !== "function"
  ) {
    return false;
  }

  try {
    const payload = await buildAudioPayload(source, ptt);

    if (!payload) {
      console.error("[VOICE] Invalid or missing audio:", source);
      return false;
    }

    await sock.sendMessage(
      jid,
      payload,
      quoted ? { quoted } : undefined
    );

    return true;
  } catch (error) {
    console.error(
      "[VOICE SEND ERROR]",
      error?.message || error
    );

    return false;
  }
}

async function sendVoicePayload(
  sock,
  jid,
  category = "me",
  quoted = null,
  options = {}
) {
  const requested = String(category || "me").toLowerCase();

  const catKey = requested === "love"
    ? "lo"
    : requested;

  const pool = getPoolForCategory(catKey);

  console.log(
    `[VOICE] ${catKey}: ${pool.length} file(s) found`
  );

  if (!pool.length) {
    console.warn(
      `[VOICE] No files found for "${catKey}" in ${AUDIO_DIR}`
    );

    return {
      ok: false,
      reason: "VOICE_FILE_NOT_FOUND",
      count: 0
    };
  }

  if (catKey === "me" && options.all === true) {
    let sent = 0;

    for (const source of pool) {
      const ok = await sendVoiceSafe(
        sock,
        jid,
        quoted,
        source,
        options
      );

      if (ok) sent++;
    }

    return {
      ok: sent > 0,
      count: sent
    };
  }

  const chosen = pickRandomItem(
    pool,
    lastSentByCategory[catKey] || ""
  );

  if (!chosen) {
    return {
      ok: false,
      reason: "NO_AUDIO_SELECTED",
      count: 0
    };
  }

  const ok = await sendVoiceSafe(
    sock,
    jid,
    quoted,
    chosen,
    options
  );

  if (ok) {
    lastSentByCategory[catKey] = chosen;
  }

  return {
    ok,
    count: ok ? 1 : 0,
    filePath: chosen
  };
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
