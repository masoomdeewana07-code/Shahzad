const { readJson } = require("../lib/database");
const modeStore = require("../lib/modeStore");

function getCurrentMode(sessionId = "") {
  try {
    return modeStore.getMode(sessionId);
  } catch (_) {
    return "public";
  }
}

async function handleGroupUpdate(sock, update, sessionId = "") {
  const groupJid = update?.id;

  if (
    !sock ||
    !groupJid ||
    !groupJid.endsWith("@g.us") ||
    !Array.isArray(update.participants) ||
    !update.participants.length
  ) return;

  const db = readJson("welcome", {});
  const cfg = db && typeof db === "object" ? db[groupJid] : null;
  if (!cfg) return;

  if (getCurrentMode(sessionId) === "private" && cfg.allowInPrivate !== true) {
    return;
  }

  const isAdd = update.action === "add";
  const isRemove = update.action === "remove";
  if (!isAdd && !isRemove) return;

  const enabled = isAdd
    ? (cfg.welcomeEnabled === undefined ? Boolean(cfg.enabled) : Boolean(cfg.welcomeEnabled))
    : (cfg.goodbyeEnabled === undefined ? Boolean(cfg.enabled) : Boolean(cfg.goodbyeEnabled));

  if (!enabled) return;

  for (const participant of update.participants) {
    if (!participant) continue;

    const number = String(participant).split("@")[0].split(":")[0];
    const template = isAdd
      ? (cfg.welcomeText || "🌸 Welcome @user to the group!")
      : (cfg.goodbyeText || "👋 Goodbye @user.");

    const text = String(template).replace(/@user\b/gi, `@${number}`);

    try {
      await sock.sendMessage(groupJid, {
        text,
        mentions: [participant]
      });
    } catch (err) {
      console.error("[WELCOME SEND ERROR]", err?.message || err);
    }
  }
}

module.exports = { handleGroupUpdate };
