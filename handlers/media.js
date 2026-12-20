const {
  getQuotedOrOwn,
  downloadWaMedia
} = require("../lib/media");

function detectMedia(msg) {
  const source = getQuotedOrOwn(msg);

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
