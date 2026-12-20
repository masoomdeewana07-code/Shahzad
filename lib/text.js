function extractText(msg) {
  const m = msg?.message || {};
  return (
    m.conversation ||
    m.extendedTextMessage?.text ||
    m.imageMessage?.caption ||
    m.videoMessage?.caption ||
    m.buttonsResponseMessage?.selectedButtonId ||
    m.listResponseMessage?.singleSelectReply?.selectedRowId ||
    ""
  );
}

function getSenderJid(msg, sock) {
  if (msg?.key?.fromMe && sock?.user?.id) {
    return sock.user.id.split(":")[0] + "@s.whatsapp.net";
  }
  return msg?.key?.participant || msg?.key?.remoteJid || "";
}

module.exports = { extractText, getSenderJid };
