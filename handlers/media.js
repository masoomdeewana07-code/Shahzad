const {
  getQuotedOrOwn,
  downloadWaMedia
} = require("../lib/media");

function unwrapViewOnceSource(msg) {
  const raw =
    typeof getQuotedOrOwn === "function"
      ? getQuotedOrOwn(msg)
      : msg?.message;

  if (!raw || typeof raw !== "object") return {};

  return (
    raw?.viewOnceMessage?.message ||
    raw?.viewOnceMessageV2?.message ||
    raw?.viewOnceMessageV2Extension?.message ||
    raw
  );
}

function detectMedia(msg) {
  const source = unwrapViewOnceSource(msg);

  if (source.imageMessage) {
    return {
      type: "image",
      node: source.imageMessage
    };
  }

  if (source.videoMessage) {
    return {
      type: "video",
      node: source.videoMessage
    };
  }

  if (source.audioMessage) {
    return {
      type: "audio",
      node: source.audioMessage
    };
  }

  if (source.stickerMessage) {
    return {
      type: "sticker",
      node: source.stickerMessage
    };
  }

  return null;
}

async function downloadTarget(msg) {
  const target = detectMedia(msg);

  if (!target) {
    throw new Error(
      "Reply to an image, video, audio or sticker."
    );
  }

  const buffer = await downloadWaMedia(
    target.node,
    target.type
  );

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
