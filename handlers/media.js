async function handleMedia(sock, msg) {
  const m = msg.message || {};
  const hasMedia = Boolean(m.imageMessage || m.videoMessage || m.audioMessage || m.stickerMessage);
  if (!hasMedia) return null;
  return { sock, msg };
}

module.exports = { handleMedia };
