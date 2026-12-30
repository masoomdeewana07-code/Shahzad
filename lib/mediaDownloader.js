const axios = require("axios");
const yts = require("yt-search");

const MAX_SIZE = 64 * 1024 * 1024;
const ARCHIVE_API = "https://archive.org";
const BOT_SIGNATURE = "SHAHZAD ZAKHMI MD";
const DOWNLOAD_API_URL = process.env.YT_DOWNLOAD_API_URL || "";

const AUDIO_EXT = [".mp3", ".m4a", ".ogg", ".opus", ".wav"];
const VIDEO_EXT = [".mp4"];

const REGION_TERMS = [
  "pakistani", "pakistan", "saraiki", "seraiki", "punjabi", "urdu",
  "indian", "india", "hindi", "bollywood", "lollywood", "coke studio",
  "qawwali", "bhangra", "desi", "dj remix", "remix"
];

const REGIONAL_ARTISTS = [
  "atif aslam", "rahat fateh ali khan", "ali zafar", "atif",
  "nusrat fateh ali khan", "attaullah khan", "ataullah", "shazia khushk",
  "arif lohar", "abida parveen", "sajjad ali", "asrar", "bilal saeed",
  "momina mustehsan", "asim azhar", "talha anjum", "talha yunus",
  "young stunners", "arijit singh", "udit narayan", "alka yagnik",
  "shreya ghoshal", "sonu nigam", "kishore kumar", "lata mangeshkar",
  "diljit dosanjh", "sidhu moose wala", "karan aujla", "badshah",
  "honey singh", "neha kakkar", "jubin nautiyal"
];

const FOREIGN_TERMS = [
  "k-pop", "kpop", "reggaeton", "spanish song",
  "arabic song", "turkish song", "russian song", "phonk", "nightcore"
];

function cleanQuery(value) {
  return String(value || "")
    .replace(/[^\p{L}\p{N}\s._-]/gu, " ")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, 150);
}

function buildQueries(query) {
  const clean = cleanQuery(query);
  if (!clean) return [];
  return [
    clean,
    `${clean} Pakistani Urdu Punjabi Saraiki song`,
    `${clean} Indian Hindi Punjabi Bollywood song`,
    `${clean} Coke Studio desi music`
  ];
}

function scoreResult(text = "") {
  const lower = String(text).toLowerCase();
  if (FOREIGN_TERMS.some((term) => lower.includes(term))) return -100;

  let score = 0;
  for (const term of REGION_TERMS) if (lower.includes(term)) score += 5;
  for (const artist of REGIONAL_ARTISTS) if (lower.includes(artist)) score += 12;
  return score;
}

function formatNumber(n) {
  const num = Number(n);
  if (!Number.isFinite(num) || num <= 0) return null;
  if (num >= 1e9) return `${(num / 1e9).toFixed(1)}B`;
  if (num >= 1e6) return `${(num / 1e6).toFixed(1)}M`;
  if (num >= 1e3) return `${(num / 1e3).toFixed(1)}K`;
  return String(num);
}

async function searchYouTube(query) {
  const clean = cleanQuery(query);
  if (!clean) return [];

  const found = new Map();
  for (const term of buildQueries(clean)) {
    try {
      const res = await yts({ query: term, pages: 1 });
      for (const video of (res.videos || []).slice(0, 10)) {
        if (!video.url || !video.title) continue;
        const channel = video.author?.name || "Unknown";
        const score = scoreResult(`${video.title} ${channel}`);
        if (score < 0) continue;

        const item = {
          title: video.title,
          url: video.url,
          videoId: video.videoId || "",
          channel,
          views: formatNumber(video.views) || "N/A",
          duration: video.timestamp || "N/A",
          thumbnail: video.thumbnail || video.image || "",
          score,
          source: "YouTube"
        };

        const prev = found.get(video.url);
        if (!prev || item.score > prev.score) found.set(video.url, item);
      }
    } catch (err) {
      console.error("[YOUTUBE SEARCH]", err?.message || err);
    }
  }

  return [...found.values()].sort((a, b) => b.score - a.score).slice(0, 8);
}

async function downloadThumbnailBuffer(url) {
  if (!url) return null;
  try {
    const res = await axios.get(url, { responseType: "arraybuffer", timeout: 20000 });
    const buf = Buffer.from(res.data);
    return buf.length ? buf : null;
  } catch {
    return null;
  }
}

async function downloadViaBridge(video, type) {
  if (!DOWNLOAD_API_URL) return null;

  const res = await axios.post(
    DOWNLOAD_API_URL,
    { url: video.url, videoId: video.videoId, type },
    {
      responseType: "arraybuffer",
      timeout: 120000,
      maxContentLength: MAX_SIZE,
      maxBodyLength: MAX_SIZE
    }
  );

  const buffer = Buffer.from(res.data);
  if (!buffer.length || buffer.length > MAX_SIZE) {
    throw new Error("Bridge returned empty or oversized file.");
  }

  const ct = String(res.headers["content-type"] || "").toLowerCase();
  const mimetype =
    type === "audio"
      ? (ct.includes("audio") ? ct : "audio/mpeg")
      : (ct.includes("video") ? ct : "video/mp4");

  return { buffer, mimetype };
}

function allowedRights(metadata) {
  const info = metadata?.metadata || {};
  const rights = [info.licenseurl, info.license, info.rights, info.description]
    .filter(Boolean).join(" ").toLowerCase();
  return (
    rights.includes("creativecommons.org/licenses/") ||
    rights.includes("public domain") ||
    rights.includes("publicdomain")
  );
}

async function fetchArchiveFallback(query, type) {
  const mediaType = type === "audio" ? "audio" : "movies";
  const exts = type === "audio" ? AUDIO_EXT : VIDEO_EXT;
  const safeQuery = cleanQuery(query);
  if (!safeQuery) return null;

  const res = await axios.get(`${ARCHIVE_API}/advancedsearch.php`, {
    params: {
      q: `title:("${safeQuery}") AND mediatype:${mediaType}`,
      "fl[]": ["identifier", "title"],
      rows: 8,
      page: 1,
      output: "json"
    },
    timeout: 20000
  });

  for (const doc of res.data?.response?.docs || []) {
    if (!doc.identifier) continue;
    try {
      const metaRes = await axios.get(`${ARCHIVE_API}/metadata/${encodeURIComponent(doc.identifier)}`, { timeout: 20000 });
      const metadata = metaRes.data;
      if (!allowedRights(metadata)) continue;

      const file = (metadata?.files || []).find((f) => {
        const name = String(f.name || "").toLowerCase();
        const size = Number(f.size || 0);
        return exts.some((ext) => name.endsWith(ext)) && size > 0 && size <= MAX_SIZE && !f.private;
      });
      if (!file) continue;

      const safeName = String(file.name).split("/").map(encodeURIComponent).join("/");
      const dlRes = await axios.get(`${ARCHIVE_API}/download/${encodeURIComponent(doc.identifier)}/${safeName}`, {
        responseType: "arraybuffer",
        timeout: 60000,
        maxRedirects: 5
      });
      const buffer = Buffer.from(dlRes.data);
      if (!buffer.length || buffer.length > MAX_SIZE) continue;

      const ext = String(file.name).split(".").pop().toLowerCase();
      const mimeMap = {
        mp3: "audio/mpeg", m4a: "audio/mp4", ogg: "audio/ogg; codecs=opus",
        opus: "audio/ogg; codecs=opus", wav: "audio/wav", mp4: "video/mp4"
      };
      return { buffer, mimetype: mimeMap[ext] || "application/octet-stream" };
    } catch {}
  }
  return null;
}

function buildInfoCard(meta, type) {
  const icon = type === "audio" ? "🎵" : "🎬";
  return [
    `${icon} *${meta.title}*`,
    `👤 Channel: ${meta.channel || "Unknown"}`,
    `👁️ Views: ${meta.views || "N/A"}`,
    `⏱️ Duration: ${meta.duration || "N/A"}`,
    `🔗 Link: ${meta.url || "N/A"}`,
    "",
    BOT_SIGNATURE
  ].join("\n");
}

async function fetchMediaFromApi(query, type = "audio") {
  const clean = cleanQuery(query);
  if (!clean) throw new Error("Please enter a song or video name.");
  if (!["audio", "video"].includes(type)) throw new Error("Invalid media type.");

  const results = await searchYouTube(clean);
  const top = results[0] || {
    title: clean,
    channel: "Unknown",
    views: "N/A",
    duration: "N/A",
    url: ""
  };

  const thumbnailBuffer = await downloadThumbnailBuffer(top.thumbnail);
  const infoCard = buildInfoCard(top, type);

  for (const video of results.slice(0, 3)) {
    try {
      const bridged = await downloadViaBridge(video, type);
      if (bridged) {
        return {
          ...bridged,
          ...top,
          thumbnailBuffer,
          infoCard
        };
      }
    } catch (err) {
      console.error("[YT BRIDGE]", err?.message || err);
    }
  }

  const archiveMedia = await fetchArchiveFallback(clean, type);
  if (archiveMedia) {
    return {
      ...archiveMedia,
      ...top,
      thumbnailBuffer,
      infoCard
    };
  }

  const err = new Error("Direct YouTube download is not configured. Search results attached.");
  err.searchResults = results;
  err.meta = top;
  err.thumbnailBuffer = thumbnailBuffer;
  err.infoCard = infoCard;
  throw err;
}

module.exports = {
  BOT_SIGNATURE,
  fetchMediaFromApi,
  searchYouTube,
  buildQueries
};
