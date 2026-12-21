const config = require("../config");
const { fetchJson, fetchBuffer } = require("./mediaHelper");

function getApiUrl(type = "audio") {
  const specific =
    type === "audio"
      ? process.env.AUDIO_API_URL || config.audioApiUrl
      : type === "video"
        ? process.env.VIDEO_API_URL || config.videoApiUrl
        : process.env.MOVIE_API_URL || config.movieApiUrl;

  const base = specific || process.env.DOWNLOAD_API_URL || config.downloadApiUrl || "";
  return String(base).trim().replace(/\/+$/, "");
}

function deepFindUrl(obj, type, depth = 0) {
  if (!obj || typeof obj !== "object" || depth > 5) return null;

  const keysByType = {
    audio: ["audioUrl", "audio", "mp3", "streamUrl", "downloadUrl", "url"],
    video: ["videoUrl", "video", "mp4", "streamUrl", "downloadUrl", "url"],
    movie: ["movieUrl", "videoUrl", "streamUrl", "downloadUrl", "mp4", "url"]
  };
  const preferredKeys = keysByType[type] || keysByType.video;

  for (const key of preferredKeys) {
    const val = obj[key];
    if (typeof val === "string" && /^https?:\/\//i.test(val)) return val;
  }

  for (const val of Object.values(obj)) {
    if (val && typeof val === "object") {
      const found = deepFindUrl(val, type, depth + 1);
      if (found) return found;
    }
  }
  return null;
}

async function fetchMediaFromApi(queryOrUrl, type = "audio") {
  const baseUrl = getApiUrl(type);
  if (!baseUrl) {
    throw new Error("DOWNLOAD_API_URL سیٹ نہیں ہے۔");
  }

  const clean = String(queryOrUrl || "").trim();
  const isUrl = /^https?:\/\//i.test(clean);
  const enc = encodeURIComponent(clean);

  const endpoints = isUrl
    ? [`${baseUrl}?url=${enc}&type=${type}`, `${baseUrl}?url=${enc}`]
    : [
        `${baseUrl}?query=${enc}&type=${type}`,
        `${baseUrl}?q=${enc}&type=${type}`,
        `${baseUrl}?search=${enc}&type=${type}`
      ];

  let lastErr = null;

  for (const endpoint of endpoints) {
    try {
      const res = await fetch(endpoint, {
        headers: { Accept: "application/json, */*" },
        signal: AbortSignal.timeout(35000)
      });

      const rawText = await res.text();
      const trimmed = rawText.trim();

      if (!res.ok) {
        lastErr = new Error(`API HTTP ${res.status}`);
        continue;
      }

      if (trimmed.startsWith("<!DOCTYPE") || trimmed.startsWith("<!doctype") || trimmed.startsWith("<html")) {
        lastErr = new Error("API نے JSON کے بجائے HTML پیج دیا (DOWNLOAD_API_URL غلط یا بلاک ہے)");
        continue;
      }

      let data;
      try {
        data = JSON.parse(trimmed);
      } catch {
        lastErr = new Error("API کا جواب valid JSON نہیں ہے");
        continue;
      }

      const mediaUrl = deepFindUrl(data, type);
      if (!mediaUrl) {
        lastErr = new Error("API JSON میں ڈاؤن لوڈ لنک نہیں ملا");
        continue;
      }

      const buffer = await fetchBuffer(mediaUrl);
      if (!buffer || buffer.length < 2048) {
        lastErr = new Error("ڈاؤن لوڈ شدہ فائل خالی یا خراب ہے");
        continue;
      }

      const root = data?.data || data?.result || data || {};
      return {
        buffer,
        title: root.title || root.name || clean,
        mimetype: type === "audio" ? "audio/mpeg" : "video/mp4"
      };
    } catch (err) {
      lastErr = err;
    }
  }

  throw lastErr || new Error("میڈیا ڈاؤن لوڈ نہیں ہو سکا");
}

module.exports = { getApiUrl, fetchMediaFromApi, fetchJson, fetchBuffer };
