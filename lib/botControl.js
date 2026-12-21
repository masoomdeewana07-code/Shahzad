const fs = require("fs");
const path = require("path");
const config = require("../config");

const DATA_DIR = path.resolve(config.dataDir || "./database");
const CONTROL_FILE = path.join(DATA_DIR, "botControl.json");
const COMMANDS_DIR = path.resolve(config.rootDir || process.cwd(), "commands");

const DEFAULT_CONTROL = {
  mode: "public", // public | private
  menuHeader: null,
  menuFooter: null,
  disabledCommands: [],
  commandModes: {}, // e.g. { me: "private", play: "public" }
  customReplies: {},
  songs: {}
};

function ensureControlStore() {
  fs.mkdirSync(DATA_DIR, { recursive: true });
  if (!fs.existsSync(CONTROL_FILE)) {
    fs.writeFileSync(CONTROL_FILE, JSON.stringify(DEFAULT_CONTROL, null, 2));
    return { ...DEFAULT_CONTROL };
  }
  try {
    const raw = JSON.parse(fs.readFileSync(CONTROL_FILE, "utf8"));
    return {
      ...DEFAULT_CONTROL,
      ...raw,
      disabledCommands: Array.isArray(raw.disabledCommands) ? raw.disabledCommands : [],
      commandModes: raw.commandModes && typeof raw.commandModes === "object" ? raw.commandModes : {},
      customReplies: raw.customReplies && typeof raw.customReplies === "object" ? raw.customReplies : {},
      songs: raw.songs && typeof raw.songs === "object" ? raw.songs : {}
    };
  } catch {
    return { ...DEFAULT_CONTROL };
  }
}

function saveControlStore(data) {
  fs.mkdirSync(DATA_DIR, { recursive: true });
  fs.writeFileSync(CONTROL_FILE, JSON.stringify(data, null, 2));
}

function setCommandMode(cmdName, mode) {
  const name = String(cmdName || "").toLowerCase().replace(/^\./, "");
  const normalized = String(mode || "").toLowerCase();
  if (!name || !["public", "private", "default"].includes(normalized)) {
    throw new Error("Mode must be public, private, or default.");
  }
  const store = ensureControlStore();
  if (normalized === "default") {
    delete store.commandModes[name];
  } else {
    store.commandModes[name] = normalized;
  }
  saveControlStore(store);
  return store.commandModes;
}

function toggleCommand(cmdName, enabled) {
  const name = String(cmdName || "").toLowerCase().replace(/^\./, "");
  const store = ensureControlStore();
  const set = new Set(store.disabledCommands);
  if (enabled) set.delete(name);
  else set.add(name);
  store.disabledCommands = [...set];
  saveControlStore(store);
  return store.disabledCommands;
}

function isCommandAllowed(cmdName, isOwner = false) {
  const name = String(cmdName || "").toLowerCase().replace(/^\./, "");
  const store = ensureControlStore();

  if (store.disabledCommands.includes(name) && !isOwner) {
    return { allowed: false, reason: "DISABLED" };
  }

  const perCmd = store.commandModes[name];
  const effectiveMode = perCmd || store.mode || "public";

  if (effectiveMode === "private" && !isOwner) {
    return { allowed: false, reason: "PRIVATE_CMD" };
  }
  return { allowed: true, reason: "OK" };
}

function setMenuDesign({ header, footer } = {}) {
  const store = ensureControlStore();
  if (typeof header === "string") store.menuHeader = header;
  if (typeof footer === "string") store.menuFooter = footer;
  saveControlStore(store);
  return { menuHeader: store.menuHeader, menuFooter: store.menuFooter };
}

function addSongEntry(key, urlOrPath) {
  const k = String(key || "").trim().toLowerCase();
  if (!k || !urlOrPath) throw new Error("Song key and source are required.");
  const store = ensureControlStore();
  store.songs[k] = String(urlOrPath).trim();
  saveControlStore(store);
  return store.songs;
}

function hotReloadCommands(registryMap) {
  let reloaded = 0;
  const walk = (dir) => {
    if (!fs.existsSync(dir)) return;
    for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
      const full = path.join(dir, entry.name);
      if (entry.isDirectory()) {
        walk(full);
      } else if (entry.isFile() && entry.name.endsWith(".js")) {
        delete require.cache[require.resolve(full)];
        const mod = require(full);
        if (mod && mod.name && registryMap instanceof Map) {
          registryMap.set(String(mod.name).toLowerCase(), mod);
          reloaded++;
        }
      }
    }
  };
  walk(COMMANDS_DIR);
  return reloaded;
}

module.exports = {
  CONTROL_FILE,
  ensureControlStore,
  saveControlStore,
  setCommandMode,
  toggleCommand,
  isCommandAllowed,
  setMenuDesign,
  addSongEntry,
  hotReloadCommands
};
