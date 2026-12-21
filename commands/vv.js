
module.exports = {
  name: "vv",
  aliases: ["viewonce", "rvo"],
  category: "tools",
  description: "Handle replied media safely",

  async execute(sock, msg, ctx = {}) {
    const jid = ctx?.jid || msg?.key?.remoteJid;
    if (!jid) return;

    const quoted =
      msg?.message?.extendedTextMessage?.contextInfo?.quotedMessage ||
      msg?.message?.imageMessage?.contextInfo?.quotedMessage ||
      msg?.message?.videoMessage?.contextInfo?.quotedMessage;

    if (!quoted) {
      return sock.sendMessage(
        jid,
        {
          text: "کسی عام تصویر یا ویڈیو پر ریپلائی کرکے `.vv` لکھیں۔"
        },
        { quoted: msg }
      );
    }

    const isViewOnce =
      quoted.viewOnceMessage ||
      quoted.viewOnceMessageV2 ||
      quoted.viewOnceMessageV2Extension;

    if (isViewOnce) {
      return sock.sendMessage(
        jid,
        {
          text:
            "🔒 یہ View Once میڈیا ہے۔\n" +
            "پرائیویسی کی وجہ سے اسے دوبارہ نہیں کھولا جا سکتا۔\n" +
            "بھیجنے والے سے عام تصویر یا ویڈیو بھیجنے کی درخواست کریں۔"
        },
        { quoted: msg }
      );
    }

    return sock.sendMessage(
      jid,
      {
        text: "یہ کمانڈ عام میڈیا کے لیے ہے، View Once کے لیے نہیں۔"
      },
      { quoted: msg }
    );
  }
};
