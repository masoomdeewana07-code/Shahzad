const { readJson, writeJson } = require("../lib/database");

function normalize(jid = "") {
  return String(jid).split(":")[0].split("@")[0];
}

async function isGroupAdmin(sock, groupJid, senderJid) {
  const meta = await sock.groupMetadata(groupJid);
  const sender = normalize(senderJid);

  return normalize(meta?.owner || "") === sender ||
    (meta?.participants || []).some(p =>
      normalize(p.id) === sender &&
      (p.admin === "admin" || p.admin === "superadmin")
    );
}

module.exports = {
  name: "welcome",
  aliases: ["goodbye", "setwelcome", "setgoodbye"],
  category: "group",
  groupOnly: true,
  description: "Toggle welcome and goodbye messages for this group",

  async execute(sock, msg, ctx = {}) {
    const jid = ctx.jid || msg?.key?.remoteJid;

    if (!jid || !jid.endsWith("@g.us")) return;

    const sender = ctx.senderJid || msg?.key?.participant || "";

    try {
      if (!(await isGroupAdmin(sock, jid, sender))) {
        await sock.sendMessage(jid, {
          text: "⛔ یہ سیٹنگ صرف گروپ ایڈمن تبدیل کر سکتا ہے۔"
        }, { quoted: msg });
        return;
      }
    } catch (err) {
      await sock.sendMessage(jid, {
        text: `گروپ ایڈمن چیک نہیں ہو سکا: ${err.message}`
      }, { quoted: msg });
      return;
    }

    const invoked = String(ctx.commandName || "welcome").toLowerCase();
    const args = String(ctx.argsText || "").trim();
    const parts = args.split(/\s+/).filter(Boolean);

    const action =
      (invoked === "goodbye" || invoked === "setgoodbye")
        ? "goodbye"
        : "welcome";

    const db = readJson("welcome", {});

    const current = db[jid] && typeof db[jid] === "object"
      ? db[jid]
      : {
          welcomeEnabled: false,
          goodbyeEnabled: false,
          welcomeText: "🌸 Welcome @user to the group!",
          goodbyeText: "👋 Goodbye @user."
        };

    if (!parts.length || !["on", "off"].includes(parts[0].toLowerCase())) {
      const flag = action === "welcome"
        ? current.welcomeEnabled
        : current.goodbyeEnabled;

      await sock.sendMessage(jid, {
        text: `*Group ${action}*
Status: *${flag ? "ON" : "OFF"}*
Use: \`.${action} on\` or \`.${action} off\`
Text: \`.${action} on Welcome @user!\``
      }, { quoted: msg });

      return;
    }

    const enabled = parts[0].toLowerCase() === "on";
    const customText = parts.slice(1).join(" ").trim();

    if (action === "welcome") {
      current.welcomeEnabled = enabled;
      if (customText) current.welcomeText = customText;
    } else {
      current.goodbyeEnabled = enabled;
      if (customText) current.goodbyeText = customText;
    }

    current.enabled = Boolean(
      current.welcomeEnabled || current.goodbyeEnabled
    );

    db[jid] = current;
    writeJson("welcome", db);

    await sock.sendMessage(jid, {
      text: `✅ ${action === "welcome" ? "Welcome" : "Goodbye"} ${enabled ? "ON" : "OFF"} ہو گیا۔`
    }, { quoted: msg });
  }
};
