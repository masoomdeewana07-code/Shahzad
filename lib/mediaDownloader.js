
const axios = require("axios");

const MAX_SIZE = 64 * 1024 * 1024;
const API = "https://archive.org";

const AUDIO_EXT = [".mp3", ".m4a", ".ogg", ".opus", ".wav"];
const VIDEO_EXT = [".mp4"];

function cleanQuery(value) {
  return String(value || "")
    .replace(/[^\p{L}\p{N}\s._-]/gu, " ")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, 150);
}

function allowedRights(metadata) {
  const info = metadata?.metadata || {};

  const rights = [
    info.licenseurl,
    info.license,
    info.rights,
    info.description
  ].filter(Boolean).join(" ").toLowerCase();

  return (
    rights.includes("creativecommons.org/licenses/") ||
    rights.includes("public domain") ||
    rights.includes("publicdomain")
  );
}

async function searchArchive(query, type) {
  const mediaType = type === "audio" ? "audio" : "movies";

  const response = await axios.get(
    `${API}/advancedsearch.php`,
    {
      params: {
        q: `title:(${query}) AND mediatype:${mediaType}`,
        "fl[]": ["identifier", "title"],
        rows: 12,
        page: 1,
        output: "json"
      },
      timeout: 25000
    }
  );

  return response.data?.response?.docs || [];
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

async function fetchMediaFromApi(query, type = "audio") {
  const clean = cleanQuery(query);

  if (!clean) {
    throw new Error("گانے یا ویڈیو کا نام لکھیں۔");
  }

  if (!["audio", "video"].includes(type)) {
    throw new Error("Media type درست نہیں ہے۔");
  }

  const results = await searchArchive(clean, type);

  if (!results.length) {
    throw new Error("اجازت یافتہ میڈیا نہیں ملا۔");
  }

  let lastError;

  for (const item of results) {
    try {
      if (!item.identifier) continue;

      const metadata = await getMetadata(item.identifier);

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
        ogg: "audio/ogg",
        opus: "audio/ogg",
        wav: "audio/wav",
        mp4: "video/mp4"
      };

      return {
        buffer,
        title: item.title || clean,
        mimetype: mimetypes[extension] || "application/octet-stream"
      };
    } catch (error) {
      lastError = error;
    }
  }

  throw new Error(
    lastError?.message || "اس نام سے قابلِ اجازت میڈیا فائل نہیں ملی۔"
  );
}

module.exports = {
  fetchMediaFromApi
};
