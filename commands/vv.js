const { downloadContentFromMessage } = require("@whiskeysockets/baileys");

const BOT_SIGNATURE = "SHAHZAD ZAKHMI MD";

function hasValidMediaKey(media) {
  if (!media || typeof media !== "object") return false;
  const key = media.mediaKey;
  if (!key) return false;
  if (Buffer.isBuffer(key)) return key.length > 0;
  if (key instanceof Uint8Array) return key.length > 0;
  if (typeof key === "object") {
    const vals = Object.values(key);
    return vals.length > 0;
  }
  return false;
}

function normalizeMediaKey(media) {
  if (!hasValidMediaKey(media)) return media;
  const key = media.mediaKey;
  if (Buffer.isBuffer(key)) return media;
  if (key instanceof Uint8Array) {
    return { ...media, mediaKey: Buffer.from(key) };
  }
  return { ...media, mediaKey: Buffer.from(Object.values(key)) };
}

function stripOuterWrappers(msg) {
  let current = msg;
  const seen = new Set();

  while (current && typeof current === "object" && !seen.has(current)) {
    seen.add(current);

    for (const k of [
      "ephemeralMessage",
      "viewOnceMessage",
      "viewOnceMessageV2",
      "viewOnceMessageV2Extension",
      "documentWithCaptionMessage",
      "editedMessage",
      "associatedChildMessage",
    ]) {
      if (current[k]?.message) {
        current = current[k].message;
        break;
      }
    }
    break;
  }
  return current;
}

function unwrapViewOnce(quoted) {
  if (!quoted || typeof quoted !== "object") return null;

  const queue = [quoted, stripOuterWrappers(quoted)];
  const visited = new Set();

  const mediaMap = [
    { key: "imageMessage", type: "image", mediaType: "image" },
    { key: "videoMessage", type: "video", mediaType: "video" },
    { key: "audioMessage", type: "audio", mediaType: "audio" },
    { key: "documentMessage", type: "document", mediaType: "document" },
  ];

  while (queue.length > 0) {
    const node = queue.shift();
    if (!node || typeof node !== "object" || visited.has(node)) continue;
    visited.add(node);

    for (const item of mediaMap) {
      const media = node[item.key];
      if (media && hasValidMediaKey(media)) {
        return {
          type: item.type,
          mediaType: item.mediaType,
          message: normalizeMediaKey(media),
        };
      }
    }

    for (const val of Object.values(node)) {
      if (val && typeof val === "object") queue.push(val);
    }
  }

  return null;
}

function findContextInfo(msg) {
  const message = msg?.message || {};
  const queue = [message];
  const visited = new Set();

  while (queue.length > 0) {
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

function buildCaption(originalCaption, label) {
  const clean = (originalCaption || "").trim();
  return clean ? `${clean}\n\n${BOT_SIGNATURE}` : `${label}\n${BOT_SIGNATURE}`;
}

module.exports = {
  name: "vv",
  aliases: ["viewonce", "rvo"],
  category: "tools",
  description: "Open replied view-once image, video, voice note, or document",

  async execute(sock, msg, ctx = {}) {
    const jid = ctx?.jid || msg?.key?.remoteJid;
    if (!jid) return;

    const contextInfo = findContextInfo(msg);
    let quoted = contextInfo?.quotedMessage || ctx?.quotedMessage;

    // Fallback: try fetching full quoted message from store if available
    if (
      contextInfo?.stanzaId &&
      ctx?.store?.loadMessage
    ) {
      try {
        const remote = contextInfo.remoteJid || jid;
        const loaded = await ctx.store.loadMessage(remote, contextInfo.stanzaId);
        if (loaded?.message) quoted = loaded.message;
      } catch (_) {}
    }

    if (!quoted) {
      return sock.sendMessage(
        jid,
        { text: "Please reply to a View-Once message with .vv." },
        { quoted: msg }
      );
    }

    const target = unwrapViewOnce(quoted);

    if (!target) {
      return sock.sendMessage(
        jid,
        {
          text: "View-Once media has no mediaKey (not cached in bot store or already expired).",
        },
        { quoted: msg }
      );
    }

    try {
      const stream = await downloadContentFromMessage(
        target.message,
        target.mediaType
      );
      const buffer = await streamToBuffer(stream);

      if (!buffer.length) {
        return sock.sendMessage(
          jid,
          { text: "Downloaded media buffer is empty. Try again." },
          { quoted: msg }
        );
      }

      if (target.type === "image") {
        return sock.sendMessage(
          jid,
          {
            image: buffer,
            caption: buildCaption(target.message.caption, "🔓 View-Once Image"),
          },
          { quoted: msg }
        );
      }

      if (target.type === "video") {
        return sock.sendMessage(
          jid,
          {
            video: buffer,
            mimetype: target.message.mimetype || "video/mp4",
            caption: buildCaption(target.message.caption, "🔓 View-Once Video"),
          },
          { quoted: msg }
        );
      }

      if (target.type === "audio") {
        await sock.sendMessage(
          jid,
          {
            audio: buffer,
            mimetype: target.message.mimetype || "audio/ogg; codecs=opus",
            ptt: Boolean(target.message.ptt),
          },
          { quoted: msg }
        );
        return sock.sendMessage(
          jid,
          { text: `🔓 View-Once Voice Note\n${BOT_SIGNATURE}` },
          { quoted: msg }
        );
      }

      if (target.type === "document") {
        return sock.sendMessage(
          jid,
          {
            document: buffer,
            fileName: target.message.fileName || "view_once_file",
            mimetype: target.message.mimetype || "application/octet-stream",
            caption: buildCaption(target.message.caption, "🔓 View-Once Document"),
          },
          { quoted: msg }
        );
      }
    } catch (err) {
      console.error("VV error:", err);
      const reason = err?.message ? ` (${err.message})` : "";
      return sock.sendMessage(
        jid,
        { text: `Failed to download or decrypt View-Once media${reason}.` },
        { quoted: msg }
      );
    }
  },
};
