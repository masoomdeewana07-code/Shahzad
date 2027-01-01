const { readJson, writeJson } = require("../lib/database");

function normalizeJid(jid = "") {
  return String(jid || "").trim().split(":")[0];
}

function phonePart(jid = "") {
  return normalizeJid(jid).split("@")[0].replace(/\D/g, "");
}

function sameIdentity(a, b) {
  const first = normalizeJid(a);
  const second = normalizeJid(b);
  if (first && second && first === second) return true;

  const firstPhone = phonePart(a);
  const secondPhone = phonePart(b);
  return Boolean(firstPhone && secondPhone && firstPhone === secondPhone);
}

async function isGroupAdmin(sock, groupJid, senderAliases) {
  const meta = await sock.groupMetadata(groupJid);
  const aliases = (Array.isArray(senderAliases) ? senderAliases : [senderAliases])
    .filter(Boolean);

  if (!aliases.length) return false;

  if (meta?.owner && aliases.some(alias => sameIdentity(alias, meta.owner))) {
    return true;
  }

  return (meta?.participants || []).some(participant => {
    const admin = participant?.admin === "admin" ||
      participant?.admin === "superadmin";
    if (!admin) return false;

    const ids = [participant.id, participant.lid, participant.phoneNumber]
      .filter(Boolean);

    return ids.some(id => aliases.some(alias => sameIdentity(alias, id)));
  });
}

function defaultGroupSettings() {
  return {
    welcomeEnabled: false,
    goodbyeEnabled: false,
    welcomeText: "🌸 Welcome @user to the group!",
    goodbyeText: "👋 Goodbye @user."
  };
}

module.exports = {
  name: "welcome",
  aliases: ["goodbye", "setwelcome", "setgoodbye"],
  category: "group",
  groupOnly: true,
  description: "Enable, disable and customize group welcome and goodbye messages",

  async execute(sock, msg, ctx = {}) {
    const jid = ctx.jid || msg?.key?.remoteJid;
    if (!jid || !jid.endsWith("@g.us")) return;

    const senderAliases = [
      ctx.senderJid,
      ctx.senderAltJid,
      ...(Array.isArray(ctx.senderAliases) ? ctx.senderAliases : []),
      msg?.key?.participant,
      msg?.key?.participantAlt
    ].filter(Boolean);

    const send = text => sock.sendMessage(
      jid,
      { text },
      { quoted: msg }
    );

    try {
      if (!(await isGroupAdmin(sock, jid, senderAliases))) {
        return send("Only group admins can change welcome and goodbye settings.");
      }
    } catch (error) {
      console.error("[WELCOME ADMIN CHECK ERROR]", error?.stack || error);
      return send("Could not verify group admin permissions. Please try again.");
    }

    const invoked = String(ctx.commandName || ctx.command || "welcome")
      .toLowerCase()
      .replace(/^\./, "");

    const action = ["goodbye", "setgoodbye"].includes(invoked)
      ? "goodbye"
      : "welcome";

    const args = String(ctx.argsText || (ctx.args || []).join(" ")).trim();
    const parts = args ? args.split(/\s+/) : [];
    const sub = String(parts[0] || "status").toLowerCase();

    const db = readJson("welcome", {});
    const saved = db[jid] && typeof db[jid] === "object" ? db[jid] : {};
    const current = {
      ...defaultGroupSettings(),
      ...saved
    };

    if (saved.welcomeEnabled === undefined) {
      current.welcomeEnabled = Boolean(saved.enabled);
    }
    if (saved.goodbyeEnabled === undefined) {
      current.goodbyeEnabled = Boolean(saved.enabled);
    }

    const enabledKey = action === "welcome" ? "welcomeEnabled" : "goodbyeEnabled";
    const textKey = action === "welcome" ? "welcomeText" : "goodbyeText";

    if (sub === "status" || sub === "help") {
      return send(
        "GROUP GREETING SETTINGS\n\n" +
        `Welcome: ${current.welcomeEnabled ? "ON 🟢" : "OFF 🔴"}\n` +
        `Goodbye: ${current.goodbyeEnabled ? "ON 🟢" : "OFF 🔴"}\n\n` +
        "Commands:\n" +
        "• .welcome on/off/status\n" +
        "• .welcome on Your message @user\n" +
        "• .goodbye on/off/status\n" +
        "• .goodbye on Your message @user"
      );
    }

    if (!["on", "off"].includes(sub)) {
      return send(
        `Usage: .${action} on/off/status\n` +
        `Custom message: .${action} on Welcome @user!`
      );
    }

    current[enabledKey] = sub === "on";

    const customText = parts.slice(1).join(" ").trim();
    if (customText) current[textKey] = customText;

    // Keep the legacy enabled flag for compatibility with older stored settings.
    current.enabled = Boolean(current.welcomeEnabled || current.goodbyeEnabled);

    db[jid] = current;
    writeJson("welcome", db);

    return send(
      `${action === "welcome" ? "Welcome" : "Goodbye"} messages are now ` +
      `${current[enabledKey] ? "ON 🟢" : "OFF 🔴"}.`
    );
  }
};
