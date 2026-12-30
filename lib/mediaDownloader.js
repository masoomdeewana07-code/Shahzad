const axios = require("axios");
const yts = require("yt-search");

const MAX_SIZE = 64 * 1024 * 1024;
const BOT_SIGNATURE = "SHAHZAD ZAKHMI MD";

const RAW_BRIDGE_URL = String(process.env.YT_DOWNLOAD_API_URL || "").trim();
const AUDIO_API = String(process.env.YT_AUDIO_API || "").trim();
const VIDEO_API = String(process.env.YT_VIDEO_API || "").trim();

function normalizeBridgeEndpoint(rawUrl) {
  if (!rawUrl) return "";
  const trimmed = rawUrl.replace(/\/+$/, "");
  if (trimmed.endsWith("/download")) return trimmed;
  return `${trimmed}/download`;
}

const BRIDGE_URL = normalizeBridgeEndpoint(RAW_BRIDGE_URL);

function cleanQuery(value) {
  return String(value || "")
    .replace(/[^\p{L}\p{N}\s._-]/gu, " ")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, 150);
}

function formatNumber(n) {
  const num = Number(n);
  if (!Number.isFinite(num) || num <= 0) return "N/A";
  if (num >= 1e9) return `${(num / 1e9).toFixed(1)}B`;
  if (num >= 1e6) return `${(num / 1e6).toFixed(1)}M`;
  if (num >= 1e3) return `${(num / 1e3).toFixed(1)}K`;
  return String(num);
}

async function searchYouTube(query) {
  const clean = cleanQuery(query);
  if (!clean) return [];

  const res = await yts({ query: clean, pages: 1 });
  return (res.videos || [])
    .filter((v) => v?.url && v?.title)
    .slice(0, 8)
    .map((v) => ({
      title: v.title,
      url: v.url,
      videoId: v.videoId || "",
      channel: v.author?.name || "Unknown",
      views: formatNumber(v.views),
      duration: v.timestamp || "N/A",
      thumbnail: v.thumbnail || v.image || ""
    }));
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

async function tryExternalDownload(video, type) {
  const directEndpoint = type === "audio" ? AUDIO_API : VIDEO_API;

  if (directEndpoint) {
    const sep = directEndpoint.includes("?") ? "&" : "?";
    const res = await axios.get(
      `${directEndpoint}${sep}url=${encodeURIComponent(video.url)}&id=${encodeURIComponent(video.videoId)}`,
      {
        responseType: "arraybuffer",
        timeout: 120000,
        maxContentLength: MAX_SIZE,
        maxBodyLength: MAX_SIZE
      }
    );
    const buffer = Buffer.from(res.data);
    if (buffer.length > 0 && buffer.length <= MAX_SIZE) {
      return {
        buffer,
        mimetype: type === "audio" ? "audio/mpeg" : "video/mp4"
      };
    }
  }

  if (BRIDGE_URL) {
    const res = await axios.post(
      BRIDGE_URL,
      { url: video.url, videoId: video.videoId, type },
      {
        responseType: "arraybuffer",
        timeout: 120000,
        maxContentLength: MAX_SIZE,
        maxBodyLength: MAX_SIZE
      }
    );
    const buffer = Buffer.from(res.data);
    if (buffer.length > 0 && buffer.length <= MAX_SIZE) {
      const ct = String(res.headers["content-type"] || "").toLowerCase();
      return {
        buffer,
        mimetype:
          type === "audio"
            ? (ct.includes("audio") ? ct : "audio/mpeg")
            : (ct.includes("video") ? ct : "video/mp4")
      };
    }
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

  const results = await searchYouTube(clean);
  const top = results[0] || {
    title: clean,
    channel: "Unknown",
    views: "N/A",
    duration: "N/A",
    url: "",
    thumbnail: ""
  };

  const thumbnailBuffer = await downloadThumbnailBuffer(top.thumbnail);
  const infoCard = buildInfoCard(top, type);

  for (const video of results.slice(0, 3)) {
    try {
      const media = await tryExternalDownload(video, type);
      if (media?.buffer) {
        return { ...top, ...media, thumbnailBuffer, infoCard };
      }
    } catch (err) {
      console.error("[MEDIA DOWNLOAD]", err?.message || err);
    }
  }

  const err = new Error("Download API is not configured or unreachable on Railway.");
  err.searchResults = results;
  err.thumbnailBuffer = thumbnailBuffer;
  err.infoCard = infoCard;
  throw err;
}

module.exports = {
  BOT_SIGNATURE,
  fetchMediaFromApi,
  searchYouTube
};
