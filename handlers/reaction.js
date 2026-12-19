const { readDB, writeDB } = require("../lib/database");

async function handleReaction(sock, reactions) {
  const db = readDB("reactions", {});
  for (const item of reactions) {
    const key = item.key?.id;
    if (!key) continue;
    db[key] = {
      text: item.reaction?.text || "",
      author: item.key?.participant || item.key?.remoteJid,
      updatedAt: Date.now(),
    };
  }
  writeDB("reactions", db);
}

module.exports = { handleReaction };
