const { downloadContentFromMessage } = require("@whiskeysockets/baileys");

function getQuotedMessage(msg) {
  const m = msg?.message || {};
  const ctx =
    m?.extendedTextMessage?.contextInfo ||
    m?.imageMessage?.contextInfo ||
    m?.videoMessage?.contextInfo ||
    m?.audioMessage?.contextInfo ||
    m?.documentMessage?.contextInfo ||
    m?.stickerMessage?.contextInfo ||
    null;
  return ctx?.quotedMessage || null;
}

function unwrapMedia(quoted) {
  if (!quoted || typeof quoted !== "object") return null;

  const inner =
    quoted?.viewOnceMessageV2Extension?.message ||
    quoted?.viewOnceMessageV2?.message ||
    quoted?.viewOnceMessage?.message ||
    quoted?.ephemeralMessage?.message ||
    quoted;

  for (const [key, type] of [
    ["imageMessage", "image"],
    ["videoMessage", "video"],
    ["audioMessage", "audio"]
  ]) {
    const node = inner?.[key];
    if (node) {
      const hasKeys = Boolean(node.mediaKey && (node.directPath || node.url));
      return { type, node, hasKeys };
    }
  }
  return null;
}

module.exports = {
  name: "vv",
  aliases: ["viewonce", "rvo", "open"],
  category: "tools",
  async execute(sock, msg, ctx = {}) {
    const jid = ctx?.jid || msg?.key?.remoteJid;
    if (!jid) return;

    const quoted = getQuotedMessage(msg);
    const target = unwrapMedia(quoted);

    if (!target) {
      await sock.sendMessage(jid, { text: "کسی View Once تصویر، ویڈیو یا وائس کو ریپلائی کریں۔" }, { quoted: msg });
      return;
    }

    if (!target.hasKeys) {
      await sock.sendMessage(
        jid,
        { text: "⚠️ اس View Once میسج کا `mediaKey` موصول نہیں ہوا (WhatsApp نے پہلے ہی ڈیٹا بلاک کر دیا ہے)۔" },
        { quoted: msg }
      );
      return;
    }

    try {
      const stream = await downloadContentFromMessage(target.node, target.type);
      const chunks = [];
      for await (const chunk of stream) chunks.push(chunk);
      const buffer = Buffer.concat(chunks);

      if (target.type === "image") {
        await sock.sendMessage(jid, { image: buffer, caption: target.node.caption || "🔓 View Once" }, { quoted: msg });
      } else if (target.type === "video") {
        await sock.sendMessage(jid, { video: buffer, caption: target.node.caption || "🔓 View Once" }, { quoted: msg });
      } else {
        await sock.sendMessage(
          jid,
          { audio: buffer, mimetype: target.node.mimetype || "audio/ogg; codecs=opus", ptt: Boolean(target.node.ptt) },
          { quoted: msg }
        );
      }
    } catch (err) {
      await sock.sendMessage(jid, { text: `⚠️ View Once نہیں کھل سکا: ${err?.message || err}` }, { quoted: msg });
    }
  }
};
