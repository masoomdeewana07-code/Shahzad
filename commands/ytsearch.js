const SOCIAL = (() => {
  try {
    return require("../lib/social");
  } catch {
    return {};
  }
})();

async function fallbackYouTubeSearch(query, limit = 5) {
  const endpoint = `https://www.youtube.com/results?search_query=${encodeURIComponent(query)}`;
  const res = await fetch(endpoint, {
    headers: {
      "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36",
      "Accept-Language": "en-US,en;q=0.9"
    },
    signal: AbortSignal.timeout(20000)
  });

  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  const html = await res.text();

  const match = html.match(/var ytInitialData = (\{.*?\});<\/script>/s);
  if (!match) return [];

  const data = JSON.parse(match[1]);
  const contents =
    data?.contents?.twoColumnSearchResultsRenderer?.primaryContents?.sectionListRenderer?.contents || [];

  const items = [];
  for (const section of contents) {
    const list = section?.itemSectionRenderer?.contents || [];
    for (const entry of list) {
      const vid = entry?.videoRenderer;
      if (!vid?.videoId) continue;

      const title =
        vid?.title?.runs?.map((r) => r.text).join("") || "Untitled";
      const duration = vid?.lengthText?.simpleText || "N/A";
      const url = `https://youtu.be/${vid.videoId}`;

      items.push({ title, duration, url });
      if (items.length >= limit) return items;
    }
  }
  return items;
}

module.exports = {
  name: "yts",
  aliases: ["ytsearch", "searchyt"],
  category: "social",
  description: "Search YouTube videos",

  async execute(sock, msg, ctx) {
    const jid = ctx?.jid || msg?.key?.remoteJid;
    if (!jid) return;

    const query = String(ctx?.argsText || (ctx?.args || []).join(" ") || "").trim();
    if (!query) {
      await sock.sendMessage(
        jid,
        { text: "استعمال: `.yts <گانے یا ٹاپک کا نام>`" },
        { quoted: msg }
      );
      return;
    }

    let results = [];
    try {
      if (typeof SOCIAL.searchYouTube === "function") {
        results = await SOCIAL.searchYouTube(query);
      }
      if (!Array.isArray(results) || !results.length) {
        results = await fallbackYouTubeSearch(query, 5);
      }
    } catch (err) {
      await sock.sendMessage(
        jid,
        { text: `⚠️ YouTube سرچ میں مسئلہ آیا: ${err.message}` },
        { quoted: msg }
      );
      return;
    }

    if (!results.length) {
      await sock.sendMessage(jid, { text: "کوئی نتیجہ نہیں ملا۔" }, { quoted: msg });
      return;
    }

    const lines = results.slice(0, 5).map((item, idx) => {
      const title = item?.title || "Untitled";
      const duration = item?.duration || "N/A";
      const url = item?.url || "";
      return `${idx + 1}. *${title}* (${duration})\n   ${url}`;
    });

    await sock.sendMessage(
      jid,
      { text: `*SHAHZAD MD — YouTube Search*\n\n${lines.join("\n\n")}` },
      { quoted: msg }
    );
  }
};
