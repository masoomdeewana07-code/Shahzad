const { downloadContentFromMessage } = require("@whiskeysockets/baileys");

function unwrapMessage(m) {
  let curr = m;
  for (let i = 0; i < 6 && curr; i++) {
    if (curr.ephemeralMessage?.message) curr = curr.ephemeralMessage.message;
    else if (curr.viewOnceMessage?.message) curr = curr.viewOnceMessage.message;
    else if (curr.viewOnceMessageV2?.message) curr = curr.viewOnceMessageV2.message;
    else if (curr.viewOnceMessageV2Extension?.message) curr = curr.viewOnceMessageV2Extension.message;
    else if (curr.documentWithCaptionMessage?.message) curr = curr.documentWithCaptionMessage.message;
    else break;
  }
  return curr;
}

function findMediaNode(m) {
  const root = unwrapMessage(m) || {};
  if (root.imageMessage) return { type: "image", node: root.imageMessage };
  if (root.videoMessage) return { type: "video", node: root.videoMessage };
  if (root.audioMessage) return { type: "audio", node: root.audioMessage };
  return null;
}

module.exports = {
  name: "vv",
  aliases: ["viewonce", "rvo"],
  category: "tools",
  description: "Open replied View Once media",

  async execute(sock, msg, ctx = {}) {
    const jid = ctx?.jid || msg?.key?.remoteJid;
    if (!jid) return;

    const quoted =
      msg?.message?.extendedTextMessage?.contextInfo?.quotedMessage ||
      msg?.message?.imageMessage?.contextInfo?.quotedMessage ||
      msg?.message?.videoMessage?.contextInfo?.quotedMessage;

    if (!quoted) {
      await sock.sendMessage(jid, { text: "کسی View Once تصویر یا ویڈیو کا ریپلائی دے کر `.vv` لکھیں۔" }, { quoted: msg });
      return;
    }

    const found = findMediaNode(quoted);
    if (!found) {
      await sock.sendMessage(jid, { text: "ریپلائی میں کوئی View Once میڈیا نہیں ملا۔" }, { quoted: msg });
      return;
    }

    if (!found.node.mediaKey) {
      await sock.sendMessage(
        jid,
        { text: "⚠️ اس View Once میسج کا mediaKey موصول نہیں ہوا (WhatsApp نے ڈیٹا بلاک کر دیا ہے)۔" },
        { quoted: msg }
      );
      return;
    }

    try {
      const stream = await downloadContentFromMessage(found.node, found.type);
      const chunks = [];
      for await (const chunk of stream) chunks.push(chunk);
      const buffer = Buffer.concat(chunks);

      if (found.type === "image") {
        await sock.sendMessage(jid, { image: buffer, caption: found.node.caption || "🔓 View Once" }, { quoted: msg });
      } else if (found.type === "video") {
        await sock.sendMessage(jid, { video: buffer, caption: found.node.caption || "🔓 View Once" }, { quoted: msg });
      } else {
        await sock.sendMessage(
          jid,
          { audio: buffer, mimetype: found.node.mimetype || "audio/ogg; codecs=opus", ptt: Boolean(found.node.ptt) },
          { quoted: msg }
        );
      }
    } catch (err) {
      await sock.sendMessage(jid, { text: `❌ View Once نہیں کھل سکا: ${err.message}` }, { quoted: msg });
    }
  }
};
