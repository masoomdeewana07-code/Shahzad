const { readDB } = require("../lib/database");

let modeStore = null;
try {
  modeStore = require("../lib/modeStore");
} catch (_) {
  modeStore = null;
}

function getCurrentMode() {
  try {
    if (typeof modeStore?.getMode === "function") return modeStore.getMode();
    if (typeof modeStore?.readMode === "function") return modeStore.readMode("public");
  } catch (_) {}
  return "public";
}

async function handleGroupUpdate(sock, update) {
  if (!sock || !update?.id || !Array.isArray(update.participants) || !update.participants.length) {
    return;
  }

  const rawDb = readDB("welcome", {});
  const welcomeDB = rawDb && typeof rawDb === "object" && !Array.isArray(rawDb) ? rawDb : {};
  const cfg = welcomeDB[update.id];
  if (!cfg?.enabled) return;

  if (getCurrentMode() === "private" && !cfg?.allowInPrivate) {
    return;
  }

  for (const participant of update.participants) {
    if (!participant) continue;
    const num = String(participant).split("@")[0].split(":")[0];

    try {
      if (update.action === "add") {
        const text = String(cfg.welcomeText || "Welcome @user!").replace(/@user\b/gi, `@${num}`);
        await sock.sendMessage(update.id, {
          text,
          mentions: [participant],
        });
      } else if (update.action === "remove") {
        const text = String(cfg.goodbyeText || "Allah Hafiz @user.").replace(/@user\b/gi, `@${num}`);
        await sock.sendMessage(update.id, {
          text,
          mentions: [participant],
        });
      }
    } catch (_) {}
  }
}

module.exports = { handleGroupUpdate };
