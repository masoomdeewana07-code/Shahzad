
const {
  findMediaNode,
  downloadMediaBuffer
} = require("../lib/media");

function getMessageContent(msg) {
  let content = msg?.message || {};

  // Normal ephemeral messages are supported.
  // View Once messages are intentionally not unwrapped.
  if (content.ephemeralMessage?.message) {
    content = content.ephemeralMessage.message;
  }

  return content;
}

function detectMedia(msg) {
  const content = getMessageContent(msg);
  const quoted = content?.extendedTextMessage?.contextInfo?.quotedMessage;

  const candidates = [content, quoted].filter(Boolean);

  for (const item of candidates) {
    if (item.imageMessage) {
      return { type: "image", node: item.imageMessage };
    }

    if (item.videoMessage) {
      return { type: "video", node: item.videoMessage };
    }

    if (item.audioMessage) {
      return { type: "audio", node: item.audioMessage };
    }

    if (item.stickerMessage) {
      return { type: "sticker", node: item.stickerMessage };
    }

    if (
      item.documentMessage &&
      /^(image|video|audio)\//i.test(
        item.documentMessage.mimetype || ""
      )
    ) {
      return {
        type: item.documentMessage.mimetype.split("/")[0],
        node: item.documentMessage
      };
    }
  }

  return null;
}

async function downloadTarget(msg) {
  const target = detectMedia(msg);

  if (!target) {
    throw new Error(
      "عام تصویر، ویڈیو، آڈیو یا اسٹیکر پر Reply کریں۔"
    );
  }

  const buffer = await downloadMediaBuffer(target);

  if (!buffer || !buffer.length) {
    throw new Error("Media download failed.");
  }

  return {
    type: target.type,
    buffer,
    node: target.node
  };
}

module.exports = {
  detectMedia,
  downloadTarget
};
