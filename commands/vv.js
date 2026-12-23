const { downloadContentFromMessage } = require("@whiskeysockets/baileys");

function unwrapViewOnce(quoted) {
  if (!quoted) return null;

  const inner =
    quoted.viewOnceMessage?.message ||
    quoted.viewOnceMessageV2?.message ||
    quoted.viewOnceMessageV2Extension?.message ||
    quoted;

  if (inner.imageMessage?.viewOnce) {
    return { type: "image", mediaType: "image", message: inner.imageMessage };
  }
  if (inner.videoMessage?.viewOnce) {
    return { type: "video", mediaType: "video", message: inner.videoMessage };
  }
  if (inner.audioMessage?.viewOnce) {
    return { type: "audio", mediaType: "audio", message: inner.audioMessage };
  }

  // Agar wrapper viewOnceMessage ke andar media hai (purane/naye Baileys formats)
  if (
    quoted.viewOnceMessage ||
    quoted.viewOnceMessageV2 ||
    quoted.viewOnceMessageV2Extension
  ) {
    if (inner.imageMessage) {
      return { type: "image", mediaType: "image", message: inner.imageMessage };
    }
    if (inner.videoMessage) {
      return { type: "video", mediaType: "video", message: inner.videoMessage };
    }
    if (inner.audioMessage) {
      return { type: "audio", mediaType: "audio", message: inner.audioMessage };
    }
  }

  return null;
}

async function streamToBuffer(stream) {
  const chunks = [];
  for await (const chunk of stream) {
    chunks.push(chunk);
  }
  return Buffer.concat(chunks);
}

module.exports = {
  name: "vv",
  aliases: ["viewonce", "rvo"],
  category: "tools",
  description: "Open replied view-once image, video, or voice note",

  async execute(sock, msg, ctx = {}) {
    const jid = ctx?.jid || msg?.key?.remoteJid;
    if (!jid) return;

    const contextInfo =
      msg?.message?.extendedTextMessage?.contextInfo ||
      msg?.message?.imageMessage?.contextInfo ||
      msg?.message?.videoMessage?.contextInfo ||
      msg?.message?.audioMessage?.contextInfo;

    const quoted = contextInfo?.quotedMessage;

    if (!quoted) {
      return sock.sendMessage(
        jid,
        { text: "کسی View Once تصویر، ویڈیو یا وائس پر ریپلائی کرکے `.vv` لکھیں۔" },
        { quoted: msg }
      );
    }

    const target = unwrapViewOnce(quoted);

    if (!target) {
      return sock.sendMessage(
        jid,
        { text: "یہ View Once میڈیا نہیں لگ رہا۔ براہِ کرم View Once پیغام پر ریپلائی کریں۔" },
        { quoted: msg }
      );
    }

    try {
      const stream = await downloadContentFromMessage(
        target.message,
        target.mediaType
      );
      const buffer = await streamToBuffer(stream);

      if (target.type === "image") {
        return sock.sendMessage(
          jid,
          {
            image: buffer,
            caption: target.message.caption || "🔓 View Once Image"
          },
          { quoted: msg }
        );
      }

      if (target.type === "video") {
        return sock.sendMessage(
          jid,
          {
            video: buffer,
            caption: target.message.caption || "🔓 View Once Video"
          },
          { quoted: msg }
        );
      }

      if (target.type === "audio") {
        return sock.sendMessage(
          jid,
          {
            audio: buffer,
            mimetype: target.message.mimetype || "audio/ogg; codecs=opus",
            ptt: Boolean(target.message.ptt)
          },
          { quoted: msg }
        );
      }
    } catch (err) {
      console.error("VV error:", err);
      return sock.sendMessage(
        jid,
        { text: "View Once میڈیا ڈاؤن لوڈ کرنے میں مسئلہ آیا۔" },
        { quoted: msg }
      );
    }
  }
};
