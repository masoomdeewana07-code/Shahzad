
const config = require("../config");
const {
  readJson,
  writeJson,
  updateJson
} = require("./database");

const STORE_NAME = "mode_store";

function normalizeMode(value) {
  return String(value || "").trim().toLowerCase() === "private"
    ? "private"
    : "public";
}

function getConfiguredMode() {
  const value =
    process.env.DEFAULT_MODE ||
    config.defaultMode ||
    config.botMode ||
    "public";

  return normalizeMode(value);
}

function defaultState() {
  return {
    mode: getConfiguredMode(),
    prefix: config.prefix || process.env.BOT_PREFIX || ".",
    maintenance: false,
    updatedAt: new Date().toISOString(),
    updatedBy: "system",
    groups: {}
  };
}

function getState() {
  const defaults = defaultState();
  const state = readJson(STORE_NAME, defaults) || {};

  return {
    ...defaults,
    ...state,
    mode: normalizeMode(state.mode || defaults.mode),
    prefix: String(
      state.prefix || defaults.prefix || "."
    ),
    maintenance: Boolean(state.maintenance),
    groups:
      state.groups &&
      typeof state.groups === "object" &&
      !Array.isArray(state.groups)
        ? state.groups
        : {}
  };
}

function getMode() {
  return getState().mode;
}

function setMode(nextMode, updatedBy = "owner") {
  const mode = String(nextMode || "").trim().toLowerCase();

  if (mode !== "public" && mode !== "private") {
    throw new Error("Mode must be public or private.");
  }

  const saved = updateJson(
    STORE_NAME,
    defaultState(),
    (prev) => ({
      ...defaultState(),
      ...prev,
      mode,
      updatedAt: new Date().toISOString(),
      updatedBy: String(updatedBy || "owner")
    })
  );

  return saved.mode;
}

function getPrefix() {
  return String(
    getState().prefix ||
    config.prefix ||
    process.env.BOT_PREFIX ||
    "."
  );
}

function setPrefix(nextPrefix, updatedBy = "owner") {
  const cleanPrefix = String(nextPrefix || "")
    .trim()
    .slice(0, 4);

  if (!cleanPrefix) {
    throw new Error("Prefix cannot be empty.");
  }

  const saved = updateJson(
    STORE_NAME,
    defaultState(),
    (prev) => ({
      ...defaultState(),
      ...prev,
      prefix: cleanPrefix,
      updatedAt: new Date().toISOString(),
      updatedBy: String(updatedBy || "owner")
    })
  );

  return saved.prefix;
}

function setMaintenance(enabled, updatedBy = "owner") {
  const saved = updateJson(
    STORE_NAME,
    defaultState(),
    (prev) => ({
      ...defaultState(),
      ...prev,
      maintenance: Boolean(enabled),
      updatedAt: new Date().toISOString(),
      updatedBy: String(updatedBy || "owner")
    })
  );

  return saved.maintenance;
}

function defaultGroupConfig() {
  return {
    antilink: false,
    antibot: false,
    antispam: false,
    antiword: false,
    antitag: false,
    antibadword: false,
    welcome: false,
    goodbye: false,
    warnings: {}
  };
}

function getGroupConfig(groupJid) {
  if (!groupJid) return defaultGroupConfig();

  const state = getState();
  const saved = state.groups[groupJid] || {};

  return {
    ...defaultGroupConfig(),
    ...saved,
    warnings:
      saved.warnings &&
      typeof saved.warnings === "object"
        ? saved.warnings
        : {}
  };
}

function updateGroupConfig(groupJid, patch = {}) {
  if (!groupJid) {
    throw new Error("Group JID is required.");
  }

  const saved = updateJson(
    STORE_NAME,
    defaultState(),
    (prev) => {
      const groups =
        prev.groups &&
        typeof prev.groups === "object" &&
        !Array.isArray(prev.groups)
          ? { ...prev.groups }
          : {};

      const existing = {
        ...defaultGroupConfig(),
        ...(groups[groupJid] || {})
      };

      groups[groupJid] = {
        ...existing,
        ...patch,
        warnings: {
          ...(existing.warnings || {}),
          ...(patch.warnings || {})
        }
      };

      return {
        ...defaultState(),
        ...prev,
        groups,
        updatedAt: new Date().toISOString()
      };
    }
  );

  return saved.groups[groupJid];
}

function saveStore(data = {}) {
  if (!data || typeof data !== "object" || Array.isArray(data)) {
    throw new Error("Invalid mode store data.");
  }

  const current = getState();

  const next = {
    ...current,
    ...data,
    mode: normalizeMode(data.mode || current.mode),
    groups:
      data.groups &&
      typeof data.groups === "object" &&
      !Array.isArray(data.groups)
        ? data.groups
        : current.groups,
    updatedAt: new Date().toISOString()
  };

  writeJson(STORE_NAME, next);
  return next;
}

module.exports = {
  getState,
  getMode,
  setMode,
  getPrefix,
  setPrefix,
  setMaintenance,
  getGroupConfig,
  updateGroupConfig,
  saveStore
};
