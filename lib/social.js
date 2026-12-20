const axios = require("axios");
const ytSearch = require("yt-search");
const googleTTS = require("google-tts-api");

const httpClient = axios.create({
  timeout: 25000,
  maxContentLength: 80 * 1024 * 1024,
  headers: {
    "User-Agent": "SHAHZAD-MD/2.0"
  }
});

async function searchYouTube(query) {
  const res = await ytSearch(query);
  const videos = res?.videos || [];
  return videos.slice(0, 5).map((v) => ({
    title: v.title,
    url: v.url,
    duration: v.timestamp,
    views: v.views,
    author: v.author?.name || ""
  }));
}

function getTtsUrl(text, lang = "ur") {
  const clean = String(text || "").trim().slice(0, 200);
  if (!clean) throw new Error("TTS text is empty.");
  return googleTTS.getAudioUrl(clean, {
    lang,
    slow: false,
    host: "https://translate.google.com"
  });
}

async function fetchJson(url, params = {}) {
  const { data } = await httpClient.get(url, { params });
  return data;
}

module.exports = {
  httpClient,
  searchYouTube,
  getTtsUrl,
  fetchJson
};
