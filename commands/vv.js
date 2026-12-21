const { downloadContentFromMessage } = require("@whiskeysockets/baileys");

function unwrapViewOnce(msg) {
  const ctx =
    msg?.message?.extendedTextMessage?.contextInfo ||
    msg?.message?.imageMessage?.contextInfo ||
    msg?.message?.videoMessage?.contextInfo ||
    msg?.message?.audioMessage?.contextInfo ||
    null;

  const quoted = ctx?.quotedMessage || null;
  if (!quoted) return null;

  const inner =
    quoted?.viewOnceMessage?.message ||
    quoted?.viewOnceMessageV2?.message ||
    quoted?.viewOnceMessageV2Extension?.message ||
    quoted;

  if (inner?.imageMessage) {
    return {
      type: "image",
      node: inner.imageMessage,
      caption: inner.imageMessage.caption || ""
    };
  }

  if (inner?.videoMessage) {
    return {
      type: "video",
      node: inner.videoMessage,
      caption: inner.videoMessage.caption || ""
    };
  }

  if (inner?.audioMessage) {
    return {
      type: "audio",
      node: inner.audioMessage,
      ptt: Boolean(inner.audioMessage.ptt),
      mimetype: inner.audioMessage.mimetype || "audio/ogg; codecs=opus"
    };
  }

  return null;
}

async function downloadToBuffer(node, type) {
  const stream = await downloadContentFromMessage(node, type);
  const chunks = [];
  for await (const chunk of stream) {
    chunks.push(chunk);
  }
  return Buffer.concat(chunks);
}

module.exports = {
  name: "vv",
  aliases: ["viewonce", "rvo", "open"],
  category: "tools",
  usage: ".vv (reply to view-once photo/video/voice)",
  description: "Reopen a replied View Once image, video, or voice note",

  async execute(sock, msg, ctx = {}) {
    const jid = ctx?.jid || msg?.key?.remoteJid;
    if (!jid) return;

    const target = unwrapViewOnce(msg);
    if (!target) {
      await sock.sendMessage(
        jid,
        { text: "کسی View Once تصویر، ویڈیو، یا وائس کو ریپلائی کر کے `.vv` لکھیں۔" },
        { quoted: msg }
      );
      return;
    }

    try {
      const buffer = await downloadToBuffer(target.node, target.type);
      if (!buffer || !buffer.length) {
        await sock.sendMessage(jid, { text: "میڈیا بفر خالی آیا، دوبارہ کوشش کریں۔" }, { quoted: msg });
        return;
      }

      if (target.type === "image") {
        await sock.sendMessage(
          jid,
          { image: buffer, caption: target.caption || "🔓 View Once Photo" },
          { quoted: msg }
        );
        return;
      }

      if (target.type === "video") {
        await sock.sendMessage(
          jid,
          { video: buffer, caption: target.caption || "🔓 View Once Video" },
          { quoted: msg }
        );
        return;
      }

      await sock.sendMessage(
        jid,
        {
          audio: buffer,
          mimetype: target.mimetype,
          ptt: target.ptt
        },
        { quoted: msg }
      );
    } catch (err) {
      await sock.sendMessage(
        jid,
        { text: `⚠️ View Once نہیں کھل سکا: ${err?.message || err}` },
        { quoted: msg }
      );
    }
  }
};
