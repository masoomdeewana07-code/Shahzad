const { readJson, writeJson } = require("../lib/database");

function normalizeJid(jid = "") {
  return String(jid || "").trim().split(":")[0];
}

function sameIdentity(a, b) {
  const first = normalizeJid(a);
  const second = normalizeJid(b);
  if (first && second && first === second) return true;

  const phoneA = first.split("@")[0].replace(/\D/g, "");
  const phoneB = second.split("@")[0].replace(/\D/g, "");
  return Boolean(phoneA && phoneB && phoneA === phoneB);
}

async function isGroupAdmin(sock, jid, aliases) {
  const meta = await sock.groupMetadata(jid);
  const ids = (aliases || []).filter(Boolean);

  if (meta?.owner && ids.some(id => sameIdentity(id, meta.owner))) {
    return true;
  }

  return (meta?.participants || []).some(participant => {
    if (!["admin", "superadmin"].includes(participant?.admin)) return false;
    return [participant.id, participant.lid, participant.phoneNumber]
      .filter(Boolean)
      .some(id => ids.some(alias => sameIdentity(alias, id)));
  });
}

module.exports = {
  name: "antidelete",
  aliases: ["antidel", "deletedalert"],
  category: "group",
  groupOnly: true,
  description: "Enable or disable visible group notifications when messages are deleted",

  async execute(sock, msg, ctx = {}) {
    const jid = ctx.jid || msg?.key?.remoteJid;
    if (!jid || !jid.endsWith("@g.us")) return;

    const send = text => sock.sendMessage(jid, { text }, { quoted: msg });
    const aliases = [
      ctx.senderJid,
      ctx.senderAltJid,
      ...(ctx.senderAliases || []),
      msg?.key?.participant,
      msg?.key?.participantAlt
    ].filter(Boolean);

    try {
      if (!(await isGroupAdmin(sock, jid, aliases))) {
        return send("Only group admins can change Anti-Delete settings.");
      }
    } catch (error) {
      console.error("[ANTIDELETE ADMIN CHECK ERROR]", error?.stack || error);
      return send("Could not verify group admin permissions. Please try again.");
    }

    const args = String(ctx.argsText || (ctx.args || []).join(" ")).trim().toLowerCase();
    const db = readJson("anti_delete", {});
    const enabled = Boolean(db[jid]);

    if (!args || args === "status") {
      return send(
        "ANTI-DELETE ALERT\n\n" +
        `Status: ${enabled ? "ON 🟢" : "OFF 🔴"}\n\n` +
        "When ON, the group receives a visible notice when a message is deleted.\n" +
        "Deleted message contents are not copied or forwarded.\n\n" +
        "Usage: .antidelete on/off/status"
      );
    }

    if (!["on", "off"].includes(args)) {
      return send("Usage: .antidelete on/off/status");
    }

    db[jid] = args === "on";
    writeJson("anti_delete", db);

    return send(`Anti-Delete alerts are now ${db[jid] ? "ON 🟢" : "OFF 🔴"}.`);
  }
};
