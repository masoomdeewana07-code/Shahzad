function extractText(msg) {
  const m = msg.message || {};
  return (
    m.conversation ||
    m.extendedTextMessage?.text ||
    m.imageMessage?.caption ||
    m.videoMessage?.caption ||
    ""
  ).trim();
}

function getSenderJid(msg) {
  return msg.key.participant || msg.key.remoteJid;
}

module.exports = { extractText, getSenderJid };
