const config = require("../config");
const { readJson, writeJson, updateJson } = require("./database");

const STORE_NAME = "mode_store";

function defaultState() {
  return {
    mode: config.botMode === "private" ? "private" : "public",
    prefix: config.prefix || ".",
    maintenance: false,
    updatedAt: new Date().toISOString(),
    updatedBy: "system",
    groups: {}
  };
}

function getState() {
  const state = readJson(STORE_NAME, defaultState());
  const normalizedMode = state.mode === "private" ? "private" : "public";
  return {
    ...defaultState(),
    ...state,
    mode: normalizedMode,
    groups: state.groups && typeof state.groups === "object" ? state.groups : {}
  };
}

function getMode() {
  return getState().mode;
}

function setMode(nextMode, updatedBy = "owner") {
  const cleanMode = String(nextMode || "").toLowerCase() === "private" ? "private" : "public";
  const saved = updateJson(STORE_NAME, defaultState(), (prev) => ({
    ...defaultState(),
    ...prev,
    mode: cleanMode,
    updatedAt: new Date().toISOString(),
    updatedBy: String(updatedBy || "owner")
  }));
  return saved.mode;
}

function getPrefix() {
  return String(getState().prefix || config.prefix || ".");
}

function setPrefix(nextPrefix, updatedBy = "owner") {
  const cleanPrefix = String(nextPrefix || "").trim().slice(0, 4) || ".";
  const saved = updateJson(STORE_NAME, defaultState(), (prev) => ({
    ...defaultState(),
    ...prev,
    prefix: cleanPrefix,
    updatedAt: new Date().toISOString(),
    updatedBy: String(updatedBy || "owner")
  }));
  return saved.prefix;
}

function setMaintenance(enabled, updatedBy = "owner") {
  const saved = updateJson(STORE_NAME, defaultState(), (prev) => ({
    ...defaultState(),
    ...prev,
    maintenance: Boolean(enabled),
    updatedAt: new Date().toISOString(),
    updatedBy: String(updatedBy || "owner")
  }));
  return saved.maintenance;
}

function getGroupConfig(groupJid) {
  const state = getState();
  return (
    state.groups[groupJid] || {
      antilink: false,
      antibot: false,
      antispam: false,
      antiword: false,
      antitag: false,
      antibadword: false,
      welcome: false,
      goodbye: false,
      warnings: {}
    }
  );
}

function updateGroupConfig(groupJid, patch) {
  const saved = updateJson(STORE_NAME, defaultState(), (prev) => {
    const groups = prev.groups && typeof prev.groups === "object" ? { ...prev.groups } : {};
    const existing = groups[groupJid] || {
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
    groups[groupJid] = {
      ...existing,
      ...patch,
      warnings: { ...(existing.warnings || {}), ...(patch?.warnings || {}) }
    };
    return {
      ...defaultState(),
      ...prev,
      groups
    };
  });
  return saved.groups[groupJid];
}

function saveStore(data) {
  writeJson(STORE_NAME, { ...defaultState(), ...data });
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
