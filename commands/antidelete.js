const { loadStore, saveStore } = require("../lib/groupGuard");
const { getScopeKey } = require("../lib/antiDelete");

function normalizeId(value = "") {
  return String(value || "").split(":")[0].split("@")[0].replace(/\D/g, "");
}

function isAdmin(participant) {
  return participant?.admin === "admin" || participant?.admin === "superadmin";
}

function normalizeJid(value = "") {
  return String(value || "").trim().split(":")[0];
}

function sameIdentity(a, b) {
  const left = normalizeJid(a);
  const right = normalizeJid(b);
  if (!left || !right) return false;
  if (left === right) return true;
  const leftNumber = normalizeId(left);
  const rightNumber = normalizeId(right);
  return Boolean(leftNumber && rightNumber && leftNumber === rightNumber);
}

module.exports = {
  name: "antidelete",
  aliases: ["antidel"],
  category: "group",
  groupOnly: true,
  description: "Enable transparent group notices when messages are deleted",

  async execute(sock, msg, ctx = {}) {
    const jid = ctx.jid || msg?.key?.remoteJid;
    if (!jid || !jid.endsWith("@g.us")) return;

    const send = text => sock.sendMessage(jid, { text }, { quoted: msg });
    const action = String(ctx.argsText || (ctx.args || []).join(" ") || "status").trim().toLowerCase();

    let meta;
    try {
      meta = await sock.groupMetadata(jid);
    } catch {
      return send("Unable to read group permissions. Please try again.");
    }

    const senderAliases = [
      ctx.senderJid,
      ctx.senderAltJid,
      msg?.key?.participant,
      msg?.key?.participantAlt
    ].filter(Boolean);
    const senderIsAdmin = (meta.participants || []).some(p =>
      isAdmin(p) && [p.id, p.lid, p.phoneNumber].filter(Boolean)
        .some(candidate => senderAliases.some(alias => sameIdentity(candidate, alias)))
    ) || senderAliases.some(alias => sameIdentity(meta.owner || "", alias));

    if (!senderIsAdmin) {
      return send("Only group admins can change Anti-Delete settings.");
    }

    const store = loadStore();
    store.antiDelete ||= {};
    const scope = getScopeKey(ctx.sessionId, jid);
    const enabled = store.antiDelete[scope] === true;

    if (action === "status") {
      return send(
        `Anti-Delete notices: ${enabled ? "ON" : "OFF"}\n` +
        "When ON, the bot posts a visible group notice after a delete-for-everyone event.\n" +
        "Deleted content is not recovered or forwarded privately.\n\n" +
        "Usage: .antidelete on/off/status"
      );
    }

    if (action !== "on" && action !== "off") {
      return send("Usage: .antidelete on/off/status");
    }

    store.antiDelete[scope] = action === "on";
    saveStore(store);

    return send(
      action === "on"
        ? "Anti-Delete notices are ON for this group. Delete events will be announced in the group; content is not recovered."
        : "Anti-Delete notices are OFF for this group."
    );
  }
};
