const { downloadContentFromMessage } = require("@whiskeysockets/baileys");

const BOT_SIGNATURE = "SHAHZAD ZAKHMI MD";

function hasMediaKey(media) {
  const key = media?.mediaKey;
  if (!key) return false;
  if (Buffer.isBuffer(key) || key instanceof Uint8Array) return key.length > 0;
  if (typeof key === "object") return Object.values(key).length > 0;
  return false;
}

function normalizeMedia(media) {
  const key = media.mediaKey;
  if (Buffer.isBuffer(key)) return media;
  if (key instanceof Uint8Array) return { ...media, mediaKey: Buffer.from(key) };
  return { ...media, mediaKey: Buffer.from(Object.values(key)) };
}

function extractMedia(quoted) {
  const queue = [quoted];
  const visited = new Set();
  const types = [
    ["imageMessage", "image"],
    ["videoMessage", "video"],
    ["audioMessage", "audio"],
    ["documentMessage", "document"]
  ];

  while (queue.length) {
    const node = queue.shift();
    if (!node || typeof node !== "object" || visited.has(node)) continue;
    visited.add(node);

    for (const [key, type] of types) {
      if (node[key] && hasMediaKey(node[key])) {
        return { type, message: normalizeMedia(node[key]) };
      }
    }

    for (const val of Object.values(node)) {
      if (val && typeof val === "object") queue.push(val);
    }
  }
  return null;
}

function findContextInfo(msg) {
  const queue = [msg?.message || {}];
  const visited = new Set();
  while (queue.length) {
    const node = queue.shift();
    if (!node || typeof node !== "object" || visited.has(node)) continue;
    visited.add(node);
    if (node.contextInfo?.quotedMessage) return node.contextInfo;
    for (const val of Object.values(node)) {
      if (val && typeof val === "object") queue.push(val);
    }
  }
  return null;
}

async function streamToBuffer(stream) {
  const chunks = [];
  for await (const chunk of stream) {
    chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk));
  }
  return Buffer.concat(chunks);
}

module.exports = {
  name: "vv",
  aliases: ["viewonce", "rvo"],
  category: "tools",
  description: "Unlock replied View-Once media",

  async execute(sock, msg, ctx = {}) {
    const jid = ctx?.jid || msg?.key?.remoteJid;
    if (!jid) return;

    const contextInfo = findContextInfo(msg);
    let quoted = contextInfo?.quotedMessage || ctx?.quotedMessage;

    if (contextInfo?.stanzaId && ctx?.store?.loadMessage) {
      try {
        const loaded = await ctx.store.loadMessage(contextInfo.remoteJid || jid, contextInfo.stanzaId);
        if (loaded?.message) quoted = loaded.message;
      } catch {}
    }

    if (!quoted) {
      return sock.sendMessage(jid, { text: "Please reply to a View-Once message with .vv." }, { quoted: msg });
    }

    const target = extractMedia(quoted);
    if (!target) {
      return sock.sendMessage(
        jid,
        { text: "View-Once media has no mediaKey (not cached in bot store or already expired)." },
        { quoted: msg }
      );
    }

    try {
      const stream = await downloadContentFromMessage(target.message, target.type);
      const buffer = await streamToBuffer(stream);
      if (!buffer.length) {
        return sock.sendMessage(jid, { text: "Downloaded media buffer is empty." }, { quoted: msg });
      }

      const captionBase = (target.message.caption || "").trim();
      const caption = captionBase ? `${captionBase}\n\n${BOT_SIGNATURE}` : BOT_SIGNATURE;

      if (target.type === "image") {
        return sock.sendMessage(jid, { image: buffer, caption }, { quoted: msg });
      }
      if (target.type === "video") {
        return sock.sendMessage(jid, { video: buffer, mimetype: target.message.mimetype || "video/mp4", caption }, { quoted: msg });
      }
      if (target.type === "audio") {
        await sock.sendMessage(jid, { audio: buffer, mimetype: target.message.mimetype || "audio/ogg; codecs=opus", ptt: Boolean(target.message.ptt) }, { quoted: msg });
        return sock.sendMessage(jid, { text: BOT_SIGNATURE }, { quoted: msg });
      }
      return sock.sendMessage(
        jid,
        { document: buffer, fileName: target.message.fileName || "file", mimetype: target.message.mimetype || "application/octet-stream", caption },
        { quoted: msg }
      );
    } catch (err) {
      return sock.sendMessage(
        jid,
        { text: `Failed to unlock View-Once media (${err?.message || "unknown error"}).` },
        { quoted: msg }
      );
    }
  }
};
