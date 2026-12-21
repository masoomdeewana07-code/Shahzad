const { readDB, writeDB } = require("../lib/database");

const MAX_REACTIONS = 1000;

function trimReactions(db) {
  const entries = Object.entries(db || {});
  if (entries.length <= MAX_REACTIONS) return db;

  entries.sort((a, b) => (a[1]?.updatedAt || 0) - (b[1]?.updatedAt || 0));
  return Object.fromEntries(entries.slice(-MAX_REACTIONS));
}

async function handleReaction(sock, reactions) {
  if (!Array.isArray(reactions) || !reactions.length) return;

  const rawDb = readDB("reactions", {});
  const db = rawDb && typeof rawDb === "object" && !Array.isArray(rawDb) ? rawDb : {};

  let changed = false;

  for (const item of reactions) {
    const keyId = item?.key?.id;
    if (!keyId) continue;

    const emoji = item?.reaction?.text || "";
    const author = item?.key?.participant || item?.key?.remoteJid || "";

    if (!emoji) {
      if (Object.prototype.hasOwnProperty.call(db, keyId)) {
        delete db[keyId];
        changed = true;
      }
      continue;
    }

    db[keyId] = {
      text: emoji,
      author,
      updatedAt: Date.now(),
    };
    changed = true;
  }

  if (changed) {
    writeDB("reactions", trimReactions(db));
  }
}

module.exports = { handleReaction };
