const fs = require("fs");
const path = require("path");

const DATA_DIR = path.resolve(process.cwd(), "database");
const GUARD_FILE = path.join(DATA_DIR, "groupGuard.json");

function normalizeId(jid = "") {
  return String(jid || "").split(":")[0].split("@")[0].trim();
}

function defaultStore() {
  return {
    groupBans: {},
    globalBans: [],
    bannedGroups: [],
    warnings: {}
  };
}

function loadStore() {
  try {
    if (!fs.existsSync(DATA_DIR)) fs.mkdirSync(DATA_DIR, { recursive: true });
    if (!fs.existsSync(GUARD_FILE)) return defaultStore();
    const raw = JSON.parse(fs.readFileSync(GUARD_FILE, "utf8"));
    return {
      groupBans: raw?.groupBans && typeof raw.groupBans === "object" ? raw.groupBans : {},
      globalBans: Array.isArray(raw?.globalBans)
        ? [...new Set(raw.globalBans.map(normalizeId).filter(Boolean))]
        : [],
      bannedGroups: Array.isArray(raw?.bannedGroups)
        ? [...new Set(raw.bannedGroups.filter(Boolean))]
        : [],
      warnings: raw?.warnings && typeof raw.warnings === "object" ? raw.warnings : {}
    };
  } catch {
    return defaultStore();
  }
}

function saveStore(data) {
  if (!fs.existsSync(DATA_DIR)) fs.mkdirSync(DATA_DIR, { recursive: true });
  const clean = {
    groupBans: data?.groupBans && typeof data.groupBans === "object" ? data.groupBans : {},
    globalBans: Array.isArray(data?.globalBans)
      ? [...new Set(data.globalBans.map(normalizeId).filter(Boolean))]
      : [],
    bannedGroups: Array.isArray(data?.bannedGroups)
      ? [...new Set(data.bannedGroups.filter(Boolean))]
      : [],
    warnings: data?.warnings && typeof data.warnings === "object" ? data.warnings : {}
  };
  fs.writeFileSync(GUARD_FILE, JSON.stringify(clean, null, 2));
  return clean;
}

function isUserBanned(groupJid, userJid) {
  const store = loadStore();
  const num = normalizeId(userJid);
  if (!num) return false;
  if (store.globalBans.includes(num)) return true;
  const gList = Array.isArray(store.groupBans?.[groupJid]) ? store.groupBans[groupJid] : [];
  return gList.includes(num);
}

function isGroupBanned(groupJid) {
  const store = loadStore();
  return store.bannedGroups.includes(String(groupJid || "").trim());
}

module.exports = {
  GUARD_FILE,
  normalizeId,
  loadStore,
  saveStore,
  isUserBanned,
  isGroupBanned
};
