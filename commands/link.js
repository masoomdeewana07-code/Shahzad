
const database = require("../lib/database");

const SETTINGS_KEY = "antilink";
const warnings = new Map();

function getGroupId(msg) {
  return msg?.key?.remoteJid || "";
}

function getSender(msg) {
  return msg?.key?.participant || "";
}

function readSettings() {
  try {
    if (typeof database.readJson === "function") {
      return database.readJson(SETTINGS_KEY, {});
    }
    if (typeof database.readDB === "function") {
      return database.readDB(SETTINGS_KEY, {});
    }
  } catch (err) {
    console.error("[ANTILINK DB READ]", err.message);
  }
  return {};
}

function writeSettings(data) {
  try {
    if (typeof database.writeJson === "function") {
      return database.writeJson(SETTINGS_KEY, data);
    }
    if (typeof database.writeDB === "function") {
      return database.writeDB(SETTINGS_KEY, data);
    }
  } catch (err) {
    console.error("[ANTILINK DB WRITE]", err.message);
  }
  return false;
}

function isEnabled(jid) {
  return Boolean(readSettings()[jid]);
}

function setEnabled(jid, enabled) {
  const settings = readSettings();
  settings[jid] = enabled;
  return writeSettings(settings);
}

function extractText(msg) {
  const m = msg?.message || {};
  return String(
    m.conversation ||
    m.extendedTextMessage?.text ||
    m.imageMessage?.caption ||
    m.videoMessage?.caption ||
    m.documentMessage?.caption ||
    m.buttonsResponseMessage?.selectedButtonId ||
    ""
  );
}

function containsLink(text = "") {
  return /(?:https?:\/\/|www\.|chat\.whatsapp\.com\/|whatsapp\.com\/channel\/|t\.me\/|discord\.gg\/)/i.test(text);
}

async function getMetadata(sock, jid) {
  return sock.groupMetadata(jid);
}

async function isAdmin(sock, jid, sender) {
  try {
    const metadata = await getMetadata(sock, jid);
    const participant = metadata.participants.find(
      p => p.id === sender
    );
    return Boolean(
      participant?.admin === "admin" ||
      participant?.admin === "superadmin"
    );
  } catch {
    return false;
  }
}

module.exports = {
  name: "link",
  aliases: ["antilink"],
  category: "group",
  description: "Enable or disable Anti-Link",

  async execute(sock, msg, ctx = {}) {
    const jid = getGroupId(msg);
    const sender = ctx.senderJid || getSender(msg);
    const args = String(ctx.argsText || "").trim().toLowerCase();

    if (!jid.endsWith("@g.us")) {
      return sock.sendMessage(jid, {
        text: "❌ یہ کمانڈ صرف گروپ میں استعمال کریں۔"
      });
    }

    const admin = ctx.isOwner || await isAdmin(sock, jid, sender);

    if (!admin) {
      return sock.sendMessage(jid, {
        text: "❌ صرف گروپ ایڈمن یا بوٹ اونر یہ سیٹنگ تبدیل کر سکتا ہے۔"
      });
    }

    if (args === "on") {
      setEnabled(jid, true);
      return sock.sendMessage(jid, {
        text: "🔗 Anti-Link کامیابی سے ON ہوگیا۔"
      });
    }

    if (args === "off") {
      setEnabled(jid, false);
      return sock.sendMessage(jid, {
        text: "🔓 Anti-Link بند ہوگیا۔"
      });
    }

    return sock.sendMessage(jid, {
      text: "استعمال:\n.link on\n.link off"
    });
  },

  async handleIncoming(sock, msg) {
    const jid = getGroupId(msg);
    if (!jid.endsWith("@g.us")) return false;
    if (msg?.key?.fromMe) return false;
    if (!isEnabled(jid)) return false;

    const sender = getSender(msg);
    if (!sender) return false;

    // Admins are exempt
    if (await isAdmin(sock, jid, sender)) return false;

    const text = extractText(msg);
    if (!containsLink(text)) return false;

    try {
      await sock.sendMessage(jid, {
        delete: msg.key
      });
    } catch (err) {
      console.error("[ANTILINK DELETE]", err.message);
      return false;
    }

    const warningKey = `${jid}:${sender}`;
    const count = (warnings.get(warningKey) || 0) + 1;
    warnings.set(warningKey, count);

    if (count === 1) {
      await sock.sendMessage(jid, {
        text: `⚠️ @${sender.split("@")[0]} لنک بھیجنا منع ہے۔ یہ پہلی وارننگ ہے۔`,
        mentions: [sender]
      });
      return true;
    }

    try {
      const metadata = await getMetadata(sock, jid);
      const botId = sock.user?.id?.split(":")[0];
      const bot = metadata.participants.find(
        p => p.id.split("@")[0].split(":")[0] === botId
      );

      if (!bot?.admin) {
        await sock.sendMessage(jid, {
          text: "⚠️ بوٹ کو ممبر ہٹانے کے لیے گروپ ایڈمن بنائیں۔"
        });
        return true;
      }

      await sock.groupParticipantsUpdate(jid, [sender], "remove");
      warnings.delete(warningKey);

      await sock.sendMessage(jid, {
        text: `⛔ @${sender.split("@")[0]} دوسری خلاف ورزی پر گروپ سے ہٹا دیا گیا۔`,
        mentions: [sender]
      });
    } catch (err) {
      console.error("[ANTILINK REMOVE]", err.message);
      await sock.sendMessage(jid, {
        text: "❌ ممبر کو ہٹایا نہیں جا سکا۔ بوٹ کی ایڈمن اجازت چیک کریں۔"
      });
    }

    return true;
  }
};
