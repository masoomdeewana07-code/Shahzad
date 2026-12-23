const axios = require("axios");
const yts = require("yt-search");

const MAX_SIZE = 64 * 1024 * 1024;
const API = "https://archive.org";

const AUDIO_EXT = [".mp3", ".m4a", ".ogg", ".opus", ".wav"];
const VIDEO_EXT = [".mp4"];

const PRIORITY_TERMS = [
  "pakistani", "pakistan", "saraiki", "seraiki", "punjabi",
  "urdu", "indian", "hindi", "bollywood", "coke studio",
  "ataullah", "atif aslam", "rahat fateh", "ali zafar"
];

const BLOCKED_TERMS = [
  "english", "kpop", "bts", "spanish", "reggaeton",
  "arabic", "turkish", "russian", "phonk", "nightcore"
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

  const lower = clean.toLowerCase();
  const hasRegion = PRIORITY_TERMS.some((term) => lower.includes(term));

  if (hasRegion) {
    return [
      clean,
      `${clean} Pakistani Saraiki Urdu`,
      `${clean} Indian Hindi Punjabi`
    ];
  }

  return [
    `${clean} Pakistani Saraiki`,
    `${clean} Urdu Punjabi`,
    `${clean} Indian Hindi`,
    clean
  ];
}

function scoreResult(text = "") {
  const lower = String(text).toLowerCase();
  if (BLOCKED_TERMS.some((term) => lower.includes(term))) {
    return -100;
  }

  let score = 0;
  for (const term of PRIORITY_TERMS) {
    if (lower.includes(term)) score += 10;
  }
  return score;
}

function allowedRights(metadata) {
  const info = metadata?.metadata || {};
  const rights = [
    info.licenseurl,
    info.license,
    info.rights,
    info.description
  ]
    .filter(Boolean)
    .join(" ")
    .toLowerCase();

  return (
    rights.includes("creativecommons.org/licenses/") ||
    rights.includes("public domain") ||
    rights.includes("publicdomain")
  );
}

async function searchArchive(query, type) {
  const mediaType = type === "audio" ? "audio" : "movies";

  const response = await axios.get(`${API}/advancedsearch.php`, {
    params: {
      q: `title:(${query}) AND mediatype:${mediaType}`,
      "fl[]": ["identifier", "title"],
      rows: 12,
      page: 1,
      output: "json"
    },
    timeout: 25000
  });

  const docs = response.data?.response?.docs || [];
  return docs
    .filter((d) => scoreResult(d.title || d.identifier || "") >= 0)
    .sort((a, b) => scoreResult(b.title || "") - scoreResult(a.title || ""));
}

async function searchYouTube(query) {
  const clean = cleanQuery(query);
  if (!clean) return [];

  const searchTerms = [
    `${clean} Pakistani Saraiki Urdu song`,
    `${clean} Indian Hindi Punjabi song`
  ];

  const found = new Map();

  for (const term of searchTerms) {
    try {
      const result = await yts(term);

      for (const video of (result.videos || []).slice(0, 8)) {
        if (!video.url || !video.title) continue;
        if (scoreResult(`${video.title} ${video.author?.name || ""}`) < 0) continue;

        if (!found.has(video.url)) {
          found.set(video.url, {
            title: video.title,
            url: video.url,
            duration: video.timestamp || "",
            score: scoreResult(`${video.title} ${video.author?.name || ""}`),
            source: "YouTube search result"
          });
        }
      }
    } catch (error) {
      console.error("[YOUTUBE SEARCH]", error?.message || error);
    }
  }

  return [...found.values()]
    .sort((a, b) => b.score - a.score)
    .slice(0, 6);
}

async function getMetadata(identifier) {
  const response = await axios.get(
    `${API}/metadata/${encodeURIComponent(identifier)}`,
    { timeout: 25000 }
  );
  return response.data;
}

function selectFile(metadata, type) {
  const files = metadata?.files || [];
  const extensions = type === "audio" ? AUDIO_EXT : VIDEO_EXT;

  return files.find((file) => {
    const name = String(file.name || "").toLowerCase();
    const size = Number(file.size || 0);

    return (
      extensions.some((ext) => name.endsWith(ext)) &&
      size > 0 &&
      size <= MAX_SIZE &&
      !file.private
    );
  });
}

async function downloadFile(identifier, file) {
  const safeName = String(file.name || "")
    .split("/")
    .map(encodeURIComponent)
    .join("/");

  const url = `${API}/download/${encodeURIComponent(identifier)}/${safeName}`;

  const response = await axios.get(url, {
    responseType: "arraybuffer",
    timeout: 90000,
    maxRedirects: 5,
    maxContentLength: MAX_SIZE,
    maxBodyLength: MAX_SIZE
  });

  const buffer = Buffer.from(response.data);
  if (!buffer.length || buffer.length > MAX_SIZE) {
    throw new Error("میڈیا فائل خالی یا حد سے بڑی ہے۔");
  }

  return buffer;
}

async function fetchArchiveMedia(query, type) {
  const results = await searchArchive(query, type);

  for (const item of results) {
    try {
      if (!item.identifier) continue;

      const metadata = await getMetadata(item.identifier);
      if (!allowedRights(metadata)) continue;

      const file = selectFile(metadata, type);
      if (!file) continue;

      const buffer = await downloadFile(item.identifier, file);
      const extension = String(file.name).split(".").pop().toLowerCase();

      const mimetypes = {
        mp3: "audio/mpeg",
        m4a: "audio/mp4",
        ogg: "audio/ogg; codecs=opus",
        opus: "audio/ogg; codecs=opus",
        wav: "audio/wav",
        mp4: "video/mp4"
      };

      return {
        buffer,
        title: item.title || query,
        mimetype: mimetypes[extension] || "application/octet-stream",
        source: "Internet Archive (license-checked)"
      };
    } catch (error) {
      console.error("[ARCHIVE ITEM]", error?.message || error);
    }
  }

  return null;
}

async function fetchMediaFromApi(query, type = "audio") {
  const clean = cleanQuery(query);
  if (!clean) throw new Error("گانے یا ویڈیو کا نام لکھیں۔");
  if (!["audio", "video"].includes(type)) throw new Error("Media type درست نہیں ہے۔");

  let lastError = null;

  for (const searchQuery of buildQueries(clean)) {
    try {
      const media = await fetchArchiveMedia(searchQuery, type);
      if (media) return media;
    } catch (error) {
      lastError = error;
    }
  }

  const searchResults = await searchYouTube(clean);
  const error = new Error(
    searchResults.length
      ? "براہِ راست مجاز میڈیا فائل نہیں ملی۔ نیچے متعلقہ سرچ نتائج ہیں۔"
      : (lastError?.message || "اس نام سے میڈیا نہیں ملا۔ دوسرا نام آزمائیں۔")
  );
  error.searchResults = searchResults;
  throw error;
}

module.exports = {
  fetchMediaFromApi,
  searchYouTube,
  buildQueries
};
