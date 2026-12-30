const config = require("../config");
const { readJson, writeJson } = require("./database");

const STORE_NAME = "mode_store";

function normalizeMode(value) {
  return String(value || "").trim().toLowerCase() === "private"
    ? "private"
    : "public";
}

function cleanSessionId(value) {
  return String(value || "").replace(/[^a-zA-Z0-9_-]/g, "").slice(0, 64);
}

function getConfiguredMode() {
  return normalizeMode(
    process.env.DEFAULT_MODE ||
    config.defaultMode ||
    config.botMode ||
    "public"
  );
}

function defaultState() {
  return {
    mode: getConfiguredMode(),
    prefix: config.prefix || process.env.BOT_PREFIX || ".",
    maintenance: false,
    updatedAt: new Date().toISOString(),
    updatedBy: "system",
    groups: {},
    sessions: {}
  };
}

function readRoot() {
  const defaults = defaultState();
  const raw = readJson(STORE_NAME, defaults) || {};

  return {
    ...defaults,
    ...raw,
    mode: normalizeMode(raw.mode || defaults.mode),
    prefix: String(raw.prefix || defaults.prefix || "."),
    maintenance: Boolean(raw.maintenance),
    groups: raw.groups && typeof raw.groups === "object" && !Array.isArray(raw.groups)
      ? raw.groups : {},
    sessions: raw.sessions && typeof raw.sessions === "object" && !Array.isArray(raw.sessions)
      ? raw.sessions : {}
  };
}

function getState(sessionId = "") {
  const root = readRoot();
  const sid = cleanSessionId(sessionId);

  if (!sid) return root;

  const saved = root.sessions[sid] || {};

  return {
    ...root,
    ...saved,
    mode: normalizeMode(saved.mode || root.mode),
    prefix: String(saved.prefix || root.prefix || "."),
    maintenance: Boolean(saved.maintenance ?? root.maintenance),
    sessionId: sid,
    groups: root.groups,
    sessions: root.sessions
  };
}

function getMode(sessionId = "") {
  return getState(sessionId).mode;
}

function setMode(nextMode, updatedBy = "owner", sessionId = "") {
  const mode = String(nextMode || "").trim().toLowerCase();

  if (!["public", "private"].includes(mode)) {
    throw new Error("Mode must be public or private.");
  }

  const root = readRoot();
  const sid = cleanSessionId(sessionId);

  const record = {
    ...(sid ? (root.sessions[sid] || {}) : root),
    mode,
    updatedAt: new Date().toISOString(),
    updatedBy: String(updatedBy || "owner")
  };

  if (sid) {
    root.sessions[sid] = record;
  } else {
    root.mode = mode;
    root.updatedAt = record.updatedAt;
    root.updatedBy = record.updatedBy;
  }

  writeJson(STORE_NAME, root);
  return mode;
}

function getPrefix(sessionId = "") {
  return getState(sessionId).prefix || ".";
}

function setPrefix(nextPrefix, updatedBy = "owner", sessionId = "") {
  const prefix = String(nextPrefix || "").trim().slice(0, 4);

  if (!prefix) {
    throw new Error("Prefix cannot be empty.");
  }

  const root = readRoot();
  const sid = cleanSessionId(sessionId);
  const updatedAt = new Date().toISOString();

  if (sid) {
    root.sessions[sid] = {
      ...(root.sessions[sid] || {}),
      prefix,
      updatedAt,
      updatedBy: String(updatedBy || "owner")
    };
  } else {
    root.prefix = prefix;
    root.updatedAt = updatedAt;
    root.updatedBy = String(updatedBy || "owner");
  }

  writeJson(STORE_NAME, root);
  return prefix;
}

function setMaintenance(enabled, updatedBy = "owner", sessionId = "") {
  const root = readRoot();
  const sid = cleanSessionId(sessionId);
  const value = Boolean(enabled);
  const updatedAt = new Date().toISOString();

  if (sid) {
    root.sessions[sid] = {
      ...(root.sessions[sid] || {}),
      maintenance: value,
      updatedAt,
      updatedBy: String(updatedBy || "owner")
    };
  } else {
    root.maintenance = value;
    root.updatedAt = updatedAt;
    root.updatedBy = String(updatedBy || "owner");
  }

  writeJson(STORE_NAME, root);
  return value;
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

  const saved = readRoot().groups[groupJid] || {};

  return {
    ...defaultGroupConfig(),
    ...saved,
    warnings: saved.warnings && typeof saved.warnings === "object"
      ? saved.warnings : {}
  };
}

function updateGroupConfig(groupJid, patch = {}) {
  if (!groupJid) {
    throw new Error("Group JID is required.");
  }

  const root = readRoot();

  const existing = {
    ...defaultGroupConfig(),
    ...(root.groups[groupJid] || {})
  };

  root.groups[groupJid] = {
    ...existing,
    ...patch,
    warnings: {
      ...(existing.warnings || {}),
      ...(patch.warnings || {})
    }
  };

  root.updatedAt = new Date().toISOString();
  writeJson(STORE_NAME, root);

  return root.groups[groupJid];
}

function saveStore(data = {}) {
  if (!data || typeof data !== "object" || Array.isArray(data)) {
    throw new Error("Invalid mode store data.");
  }

  const root = readRoot();

  const next = {
    ...root,
    ...data,
    mode: normalizeMode(data.mode || root.mode),
    sessions: data.sessions && typeof data.sessions === "object"
      ? data.sessions : root.sessions,
    groups: data.groups && typeof data.groups === "object"
      ? data.groups : root.groups,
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
