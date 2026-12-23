
const axios = require("axios");
const yts = require("yt-search");

const MAX_SIZE = 64 * 1024 * 1024;
const API = "https://archive.org";

const AUDIO_EXT = [".mp3", ".m4a", ".ogg", ".opus", ".wav"];
const VIDEO_EXT = [".mp4"];

// Pakistani and Indian music signals
const REGION_TERMS = [
  "pakistani", "pakistan", "saraiki", "seraiki",
  "punjabi", "urdu", "indian", "india",
  "hindi", "bollywood", "lollywood",
  "coke studio", "qawwali", "bhangra",
  "desi", "dj remix", "remix"
];

// Well-known artists from Pakistan and India
const REGIONAL_ARTISTS = [
  "atif aslam", "rahat fateh ali khan", "ali zafar",
  "atif", "nusrat fateh ali khan", "attaullah khan",
  "ataullah", "shazia khushk", "arif lohar",
  "abida parveen", "sajjad ali", "asrar",
  "bilal saeed", "momina mustehsan", "asim azhar",
  "talha anjum", "talha yunus", "young stunners",
  "arijit singh", "udit narayan", "alka yagnik",
  "shreya ghoshal", "sonu nigam", "kishore kumar",
  "lata mangeshkar", "diljit dosanjh",
  "sidhu moose wala", "karan aujla", "badshah",
  "honey singh", "neha kakkar", "jubin nautiyal"
];

// Strong foreign-music indicators only.
// Broad words such as "English" are intentionally not blocked.
const FOREIGN_TERMS = [
  "k-pop", "kpop", "reggaeton",
  "spanish song", "arabic song",
  "turkish song", "russian song",
  "phonk", "nightcore"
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
    `${clean} Pakistani Urdu Punjabi Saraiki song`,
    `${clean} Indian Hindi Punjabi Bollywood song`,
    `${clean} Pakistani Indian DJ remix`,
    `${clean} Coke Studio desi music`
  ];
}

function scoreResult(text = "") {
  const lower = String(text).toLowerCase();

  if (FOREIGN_TERMS.some(term => lower.includes(term))) {
    return -100;
  }

  let score = 0;

  for (const term of REGION_TERMS) {
    if (lower.includes(term)) score += 5;
  }

  for (const artist of REGIONAL_ARTISTS) {
    if (lower.includes(artist)) score += 12;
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

  const safeQuery = String(query || "")
    .replace(/[^\p{L}\p{N}\s._-]/gu, " ")
    .replace(/\s+/g, " ")
    .trim();

  const response = await axios.get(`${API}/advancedsearch.php`, {
    params: {
      q: `title:("${safeQuery}") AND mediatype:${mediaType}`,
      "fl[]": ["identifier", "title"],
      rows: 15,
      page: 1,
      output: "json"
    },
    timeout: 25000
  });

  const docs = response.data?.response?.docs || [];

  return docs
    .filter(item => {
      const text = `${item.title || ""} ${item.identifier || ""}`;
      return scoreResult(text) >= 0;
    })
    .sort((a, b) => {
      const scoreA = scoreResult(
        `${a.title || ""} ${a.identifier || ""}`
      );
      const scoreB = scoreResult(
        `${b.title || ""} ${b.identifier || ""}`
      );
      return scoreB - scoreA;
    });
}

async function searchYouTube(query) {
  const clean = cleanQuery(query);
  if (!clean) return [];

  const searchTerms = buildQueries(clean);
  const found = new Map();

  for (const term of searchTerms) {
    try {
      const result = await yts({
        query: term,
        pages: 1
      });

      for (const video of (result.videos || []).slice(0, 10)) {
        if (!video.url || !video.title) continue;

        const details = [
          video.title,
          video.author?.name || "",
          term
        ].join(" ");

        const score = scoreResult(details);

        if (score < 0) continue;

        if (!found.has(video.url)) {
          found.set(video.url, {
            title: video.title,
            url: video.url,
            duration: video.timestamp || "",
            score,
            source: "YouTube search link"
          });
        }
      }
    } catch (error) {
      console.error("[YOUTUBE SEARCH]", error?.message || error);
    }
  }

  return [...found.values()]
    .sort((a, b) => b.score - a.score)
    .slice(0, 8);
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

  return files.find(file => {
    const name = String(file.name || "").toLowerCase();
    const size = Number(file.size || 0);

    return (
      extensions.some(ext => name.endsWith(ext)) &&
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

  const url =
    `${API}/download/${encodeURIComponent(identifier)}/${safeName}`;

  const response = await axios.get(url, {
    responseType: "arraybuffer",
    timeout: 90000,
    maxRedirects: 5,
    maxContentLength: MAX_SIZE,
    maxBodyLength: MAX_SIZE
  });

  const buffer = Buffer.from(response.data);

  if (!buffer.length || buffer.length > MAX_SIZE) {
    throw new Error("Media file is empty or exceeds the size limit.");
  }

  return buffer;
}

async function fetchArchiveMedia(query, type) {
  const results = await searchArchive(query, type);

  for (const item of results) {
    try {
      if (!item.identifier) continue;

      const metadata = await getMetadata(item.identifier);

      // Download only files with an identifiable permitted license.
      if (!allowedRights(metadata)) continue;

      const file = selectFile(metadata, type);
      if (!file) continue;

      const buffer = await downloadFile(item.identifier, file);
      const extension = String(file.name)
        .split(".")
        .pop()
        .toLowerCase();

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
        source: "Internet Archive - license checked"
      };
    } catch (error) {
      console.error("[ARCHIVE ITEM]", error?.message || error);
    }
  }

  return null;
}

async function fetchMediaFromApi(query, type = "audio") {
  const clean = cleanQuery(query);

  if (!clean) {
    throw new Error("Please enter a song or video name.");
  }

  if (!["audio", "video"].includes(type)) {
    throw new Error("Invalid media type.");
  }

  let lastError = null;

  for (const searchQuery of buildQueries(clean)) {
    try {
      const media = await fetchArchiveMedia(searchQuery, type);
      if (media) return media;
    } catch (error) {
      lastError = error;
      console.error("[ARCHIVE SEARCH]", error?.message || error);
    }
  }

  // YouTube is used for search links only, not unauthorized downloads.
  const searchResults = await searchYouTube(clean);

  const error = new Error(
    searchResults.length
      ? "No directly downloadable licensed file was found. Search links are attached."
      : (lastError?.message || "No matching media was found.")
  );

  error.searchResults = searchResults;
  throw error;
}

module.exports = {
  fetchMediaFromApi,
  searchYouTube,
  buildQueries
};
