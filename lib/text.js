
function extractText(msg) {
  const m = msg?.message || {};

  return String(
    m.conversation ||
    m.extendedTextMessage?.text ||
    m.imageMessage?.caption ||
    m.videoMessage?.caption ||
    m.documentMessage?.caption ||
    m.buttonsResponseMessage?.selectedButtonId ||
    m.listResponseMessage?.singleSelectReply?.selectedRowId ||
    m.templateButtonReplyMessage?.selectedId ||
    ""
  );
}

function getSenderJid(msg, sock) {
  if (msg?.key?.fromMe) {
    return (
      sock?.user?.id ||
      sock?.user?.lid ||
      ""
    );
  }

  const chatJid = msg?.key?.remoteJid || "";

  if (chatJid.endsWith("@g.us")) {
    return (
      msg?.key?.participant ||
      msg?.key?.participantAlt ||
      ""
    );
  }

  return (
    msg?.key?.remoteJid ||
    msg?.key?.participant ||
    ""
  );
}

module.exports = {
  extractText,
  getSenderJid
};
