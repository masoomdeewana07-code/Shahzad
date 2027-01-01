
const fs = require("fs");
const path = require("path");
const config = require("../config");

const DATA_DIR = path.resolve(
  config.dataDir || path.join(process.cwd(), "database")
);
const GUARD_FILE = path.join(DATA_DIR, "groupGuard.json");

function normalizeId(jid = "") {
  return String(jid || "").split(":")[0].split("@")[0].replace(/\D/g, "");
}

function defaultStore() {
  return {
    groupBans: {},
    globalBans: [],
    bannedGroups: [],
    warnings: {},
    antilink: {},
    antispam: {},
    antiDelete: {}
  };
}

function loadStore() {
  try {
    fs.mkdirSync(DATA_DIR, { recursive: true });
    if (!fs.existsSync(GUARD_FILE)) return defaultStore();

    const raw = JSON.parse(fs.readFileSync(GUARD_FILE, "utf8"));
    const base = defaultStore();

    for (const key of Object.keys(base)) {
      if (key === "globalBans" || key === "bannedGroups") {
        base[key] = Array.isArray(raw[key]) ? raw[key] : [];
      } else {
        base[key] =
          raw[key] && typeof raw[key] === "object" && !Array.isArray(raw[key])
            ? raw[key]
            : {};
      }
    }
    return base;
  } catch (error) {
    console.error("[GROUP GUARD LOAD ERROR]", error);
    return defaultStore();
  }
}

function saveStore(data = {}) {
  fs.mkdirSync(DATA_DIR, { recursive: true });
  const current = defaultStore();

  for (const key of Object.keys(current)) {
    if (key === "globalBans" || key === "bannedGroups") {
      current[key] = Array.isArray(data[key]) ? data[key] : [];
    } else {
      current[key] =
        data[key] && typeof data[key] === "object" && !Array.isArray(data[key])
          ? data[key]
          : {};
    }
  }

  const temp = `${GUARD_FILE}.tmp`;
  fs.writeFileSync(temp, JSON.stringify(current, null, 2));
  fs.renameSync(temp, GUARD_FILE);
  return current;
}

function isUserBanned(groupJid, userJid) {
  const store = loadStore();
  const number = normalizeId(userJid);
  if (!number) return false;

  if (store.globalBans.map(normalizeId).includes(number)) return true;

  const groupList = Array.isArray(store.groupBans[groupJid])
    ? store.groupBans[groupJid]
    : [];

  return groupList.map(normalizeId).includes(number);
}

function isGroupBanned(groupJid) {
  return loadStore().bannedGroups.includes(String(groupJid || ""));
}

module.exports = {
  GUARD_FILE,
  normalizeId,
  loadStore,
  saveStore,
  isUserBanned,
  isGroupBanned
};
