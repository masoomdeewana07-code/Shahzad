
const fs = require("fs");
const path = require("path");
const config = require("../config");

const DATA_DIR = path.resolve(config.dataDir || "./database");
const CONTROL_FILE = path.join(DATA_DIR, "botControl.json");
const COMMANDS_DIR = path.resolve(config.rootDir || process.cwd(), "commands");

const DEFAULT_CONTROL = {
  mode: "public",
  menuHeader: null,
  menuFooter: null,
  disabledCommands: [],
  commandModes: {},
  customReplies: {},
  songs: {}
};

function normalizeCommandName(value) {
  return String(value || "")
    .trim()
    .toLowerCase()
    .replace(/^\.+/, "");
}

function ensureControlStore() {
  fs.mkdirSync(DATA_DIR, { recursive: true });

  if (!fs.existsSync(CONTROL_FILE)) {
    fs.writeFileSync(
      CONTROL_FILE,
      JSON.stringify(DEFAULT_CONTROL, null, 2)
    );
    return { ...DEFAULT_CONTROL };
  }

  try {
    const raw = JSON.parse(fs.readFileSync(CONTROL_FILE, "utf8"));

    return {
      ...DEFAULT_CONTROL,
      ...raw,
      disabledCommands: Array.isArray(raw.disabledCommands)
        ? raw.disabledCommands
        : [],
      commandModes:
        raw.commandModes &&
        typeof raw.commandModes === "object" &&
        !Array.isArray(raw.commandModes)
          ? raw.commandModes
          : {},
      customReplies:
        raw.customReplies &&
        typeof raw.customReplies === "object" &&
        !Array.isArray(raw.customReplies)
          ? raw.customReplies
          : {},
      songs:
        raw.songs &&
        typeof raw.songs === "object" &&
        !Array.isArray(raw.songs)
          ? raw.songs
          : {}
    };
  } catch (error) {
    console.error(
      "[BOT CONTROL] Invalid control store:",
      error?.message || error
    );

    return { ...DEFAULT_CONTROL };
  }
}

function saveControlStore(data) {
  if (!data || typeof data !== "object" || Array.isArray(data)) {
    throw new Error("Invalid bot control data.");
  }

  fs.mkdirSync(DATA_DIR, { recursive: true });

  const tempFile = `${CONTROL_FILE}.tmp`;

  fs.writeFileSync(tempFile, JSON.stringify(data, null, 2));
  fs.renameSync(tempFile, CONTROL_FILE);
}

function setCommandMode(cmdName, mode) {
  const name = normalizeCommandName(cmdName);
  const normalized = String(mode || "").trim().toLowerCase();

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
  const name = normalizeCommandName(cmdName);

  if (!name) {
    throw new Error("Command name is required.");
  }

  const store = ensureControlStore();
  const disabled = new Set(
    store.disabledCommands.map(normalizeCommandName)
  );

  if (enabled) {
    disabled.delete(name);
  } else {
    disabled.add(name);
  }

  store.disabledCommands = [...disabled];

  saveControlStore(store);
  return store.disabledCommands;
}

function isCommandAllowed(cmdName, isOwner = false) {
  const name = normalizeCommandName(cmdName);
  const store = ensureControlStore();

  if (isOwner) {
    return { allowed: true, reason: "OWNER" };
  }

  if (
    store.disabledCommands
      .map(normalizeCommandName)
      .includes(name)
  ) {
    return { allowed: false, reason: "DISABLED" };
  }

  // Global public/private mode is handled by modeStore.js.
  // This function only handles individual command restrictions.
  const commandMode = String(
    store.commandModes[name] || "default"
  ).toLowerCase();

  if (commandMode === "private") {
    return { allowed: false, reason: "PRIVATE_CMD" };
  }

  return { allowed: true, reason: "OK" };
}

function setMenuDesign({ header, footer } = {}) {
  const store = ensureControlStore();

  if (typeof header === "string") {
    store.menuHeader = header;
  }

  if (typeof footer === "string") {
    store.menuFooter = footer;
  }

  saveControlStore(store);

  return {
    menuHeader: store.menuHeader,
    menuFooter: store.menuFooter
  };
}

function addSongEntry(key, urlOrPath) {
  const songKey = String(key || "").trim().toLowerCase();

  if (!songKey || !urlOrPath) {
    throw new Error("Song key and source are required.");
  }

  const store = ensureControlStore();

  store.songs[songKey] = String(urlOrPath).trim();

  saveControlStore(store);
  return store.songs;
}

function hotReloadCommands(registryMap) {
  let reloaded = 0;

  function walk(dir) {
    if (!fs.existsSync(dir)) return;

    for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
      if (
        entry.name === "node_modules" ||
        entry.name.startsWith(".")
      ) {
        continue;
      }

      const full = path.join(dir, entry.name);

      if (entry.isDirectory()) {
        walk(full);
        continue;
      }

      if (!entry.isFile() || !entry.name.endsWith(".js")) {
        continue;
      }

      try {
        const resolved = require.resolve(full);
        delete require.cache[resolved];

        const mod = require(full);

        if (
          mod &&
          mod.name &&
          typeof mod.execute === "function" &&
          registryMap instanceof Map
        ) {
          const key = normalizeCommandName(mod.name);

          registryMap.set(key, mod);

          for (const alias of Array.isArray(mod.aliases)
            ? mod.aliases
            : []) {
            const aliasKey = normalizeCommandName(alias);

            if (aliasKey && !registryMap.has(aliasKey)) {
              registryMap.set(aliasKey, mod);
            }
          }

          reloaded++;
        }
      } catch (error) {
        console.error(
          `[HOT RELOAD] ${full}:`,
          error?.message || error
        );
      }
    }
  }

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
