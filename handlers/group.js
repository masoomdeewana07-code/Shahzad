const { readDB } = require("../lib/database");

async function handleGroupUpdate(sock, update) {
  const welcomeDB = readDB("welcome", {});
  const cfg = welcomeDB[update.id];
  if (!cfg?.enabled) return;

  for (const participant of update.participants) {
    const num = participant.split("@")[0];
    if (update.action === "add") {
      await sock.sendMessage(update.id, {
        text: `Welcome @${num}!`,
        mentions: [participant],
      });
    } else if (update.action === "remove") {
      await sock.sendMessage(update.id, {
        text: `Allah Hafiz @${num}.`,
        mentions: [participant],
      });
    }
  }
}

module.exports = { handleGroupUpdate };
