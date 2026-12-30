const { downloadContentFromMessage } = require("@whiskeysockets/baileys");

const BOT_SIGNATURE = "SHAHZAD ZAKHMI MD";

function stripOuterWrappers(msg) {
  let current = msg;
  const seen = new Set();

  while (current && typeof current === "object" && !seen.has(current)) {
    seen.add(current);

    if (current.ephemeralMessage?.message) {
      current = current.ephemeralMessage.message;
      continue;
    }
    if (current.viewOnceMessage?.message) {
      current = current.viewOnceMessage.message;
      continue;
    }
    if (current.viewOnceMessageV2?.message) {
      current = current.viewOnceMessageV2.message;
      continue;
    }
    if (current.viewOnceMessageV2Extension?.message) {
      current = current.viewOnceMessageV2Extension.message;
      continue;
    }
    if (current.documentWithCaptionMessage?.message) {
      current = current.documentWithCaptionMessage.message;
      continue;
    }
    if (current.editedMessage?.message) {
      current = current.editedMessage.message;
      continue;
    }
    if (current.associatedChildMessage?.message) {
      current = current.associatedChildMessage.message;
      continue;
    }
    break;
  }

  return current;
}

function hasViewOnceWrapper(msg) {
  if (!msg || typeof msg !== "object") return false;
  if (
    msg.viewOnceMessage ||
    msg.viewOnceMessageV2 ||
    msg.viewOnceMessageV2Extension
  ) {
    return true;
  }
  const nested =
    msg.ephemeralMessage?.message ||
    msg.editedMessage?.message ||
    msg.associatedChildMessage?.message;
  return nested ? hasViewOnceWrapper(nested) : false;
}

function extractMediaFromObject(obj, forceViewOnce = false) {
  if (!obj || typeof obj !== "object") return null;

  const candidates = [
    { key: "imageMessage", type: "image", mediaType: "image" },
    { key: "videoMessage", type: "video", mediaType: "video" },
    { key: "audioMessage", type: "audio", mediaType: "audio" },
    { key: "documentMessage", type: "document", mediaType: "document" },
  ];

  for (const item of candidates) {
    const media = obj[item.key];
    if (media && (forceViewOnce || Boolean(media.viewOnce))) {
      return {
        type: item.type,
        mediaType: item.mediaType,
        message: media,
      };
    }
  }

  return null;
}

function unwrapViewOnce(quoted) {
  if (!quoted || typeof quoted !== "object") return null;

  const wrapped = hasViewOnceWrapper(quoted);
  const inner = stripOuterWrappers(quoted);

  // 1) Check direct / unwrapped view-once media
  const direct = extractMediaFromObject(inner, wrapped);
  if (direct) return direct;

  // 2) Fallback: check original quoted object
  const original = extractMediaFromObject(quoted, wrapped);
  if (original) return original;

  // 3) Deep scan fallback for unusual Baileys structures
  const queue = [quoted, inner];
  const visited = new Set();

  while (queue.length > 0) {
    const node = queue.shift();
    if (!node || typeof node !== "object" || visited.has(node)) continue;
    visited.add(node);

    const found = extractMediaFromObject(node, false);
    if (found) return found;

    for (const val of Object.values(node)) {
      if (val && typeof val === "object") {
        queue.push(val);
      }
    }
  }

  return null;
}

function findContextInfo(msg) {
  const message = msg?.message || {};
  const candidates = [
    message?.extendedTextMessage?.contextInfo,
    message?.imageMessage?.contextInfo,
    message?.videoMessage?.contextInfo,
    message?.audioMessage?.contextInfo,
    message?.documentMessage?.contextInfo,
    message?.buttonsResponseMessage?.contextInfo,
    message?.templateButtonReplyMessage?.contextInfo,
    message?.interactiveResponseMessage?.contextInfo,
    message?.ephemeralMessage?.message?.extendedTextMessage?.contextInfo,
    message?.viewOnceMessage?.message?.extendedTextMessage?.contextInfo,
    message?.viewOnceMessageV2?.message?.extendedTextMessage?.contextInfo,
  ];

  for (const ctxInfo of candidates) {
    if (ctxInfo?.quotedMessage) return ctxInfo;
  }

  // Deep scan for any contextInfo with quotedMessage
  const queue = [message];
  const visited = new Set();
  while (queue.length > 0) {
    const node = queue.shift();
    if (!node || typeof node !== "object" || visited.has(node)) continue;
    visited.add(node);

    if (node.contextInfo?.quotedMessage) {
      return node.contextInfo;
    }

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
  if (!clean) {
    return `${label}\n${BOT_SIGNATURE}`;
  }
  return `${clean}\n\n${BOT_SIGNATURE}`;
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
    const quoted = contextInfo?.quotedMessage || ctx?.quotedMessage;

    if (!quoted) {
      return sock.sendMessage(
        jid,
        {
          text: "Please reply to a View-Once image, video, voice note, or document with .vv.",
        },
        { quoted: msg }
      );
    }

    const target = unwrapViewOnce(quoted);

    if (!target) {
      return sock.sendMessage(
        jid,
        {
          text: "This does not look like a View-Once media message. Reply directly to a View-Once message.",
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

      if (!buffer || buffer.length === 0) {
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
