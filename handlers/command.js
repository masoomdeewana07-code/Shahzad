const fs = require("fs");
const path = require("path");

const DEFAULT_PREFIXES = [".", "!", "/", "#"];
const MEDIA_EXTENSIONS = [".js", ".cjs", ".mjs"];

function normalizeKey(value = "") {
  return String(value || "").trim().toLowerCase();
}

function createEmptyRegistry(rootDir = "") {
  return {
    rootDir,
    commands: new Map(),      // primary name -> normalized command
    aliases: new Map(),       // alias -> primary name
    lookup: new Map(),        // primary + alias -> normalized command
    categories: new Map(),    // category -> Set(primary names)
    sources: new Map(),       // primary name -> file path
    primaryCount: 0,
    aliasCount: 0,
    errors: [],
    loadedAt: 0
  };
}

function isCommandFile(fileName = "") {
  if (!fileName || fileName.startsWith("_") || fileName.startsWith(".")) return false;
  if (fileName.endsWith(".test.js") || fileName.endsWith(".spec.js")) return false;
  return MEDIA_EXTENSIONS.some((ext) => fileName.endsWith(ext));
}

function clearModuleCache(filePath) {
  try {
    const resolved = require.resolve(filePath);
    delete require.cache[resolved];
  } catch (_) {}
}

function scanDirectory(dir, registry, depth = 0, maxDepth = 5) {
  if (!dir || depth > maxDepth || !fs.existsSync(dir)) return;

  let entries = [];
  try {
    entries = fs.readdirSync(dir, { withFileTypes: true });
  } catch (err) {
    registry.errors.push({ file: dir, error: err?.message || String(err) });
    return;
  }

  entries.sort((a, b) => a.name.localeCompare(b.name));

  for (const entry of entries) {
    const fullPath = path.join(dir, entry.name);

    if (entry.isDirectory()) {
      if (entry.name === "node_modules" || entry.name.startsWith(".")) continue;
      scanDirectory(fullPath, registry, depth + 1, maxDepth);
      continue;
    }

    if (!entry.isFile() || !isCommandFile(entry.name)) continue;

    try {
      clearModuleCache(fullPath);
      const raw = require(fullPath);
      const command = raw?.default || raw;

      if (!command || typeof command !== "object") {
        registry.errors.push({ file: fullPath, error: "Exported value is not an object" });
        continue;
      }

      const name = normalizeKey(command.name);
      if (!name || typeof command.execute !== "function") {
        console.warn(`[LOADER] Invalid command file: ${fullPath}`);
        registry.errors.push({ file: fullPath, error: "Missing name or execute()" });
        continue;
      }

      if (registry.commands.has(name)) {
        const existingPath = registry.sources.get(name);
        console.warn(`[LOADER] Duplicate primary command skipped: ${name} (${fullPath})`);
        registry.errors.push({
          file: fullPath,
          error: `Duplicate primary "${name}" (already in ${existingPath})`
        });
        continue;
      }

      const category = String(command.category || "Extra Utility").trim() || "Extra Utility";
      const normalized = {
        ...command,
        name,
        category,
        description: String(command.description || "").trim(),
        cooldownMs: Number.isFinite(Number(command.cooldownMs)) ? Number(command.cooldownMs) : 0,
        ownerOnly: Boolean(command.ownerOnly),
        groupOnly: Boolean(command.groupOnly),
        adminOnly: Boolean(command.adminOnly),
        __file: fullPath,
        aliases: []
      };

      const rawAliases = Array.isArray(command.aliases) ? command.aliases : [];
      for (const rawAlias of rawAliases) {
        const alias = normalizeKey(rawAlias);
        if (!alias || alias === name) continue;

        if (registry.commands.has(alias) || registry.aliases.has(alias)) {
          console.warn(`[LOADER] Duplicate alias skipped: ${alias} on ${name}`);
          registry.errors.push({
            file: fullPath,
            error: `Duplicate alias "${alias}" on "${name}"`
          });
          continue;
        }

        registry.aliases.set(alias, name);
        registry.lookup.set(alias, normalized);
        normalized.aliases.push(alias);
      }

      registry.commands.set(name, normalized);
      registry.lookup.set(name, normalized);
      registry.sources.set(name, fullPath);

      if (!registry.categories.has(category)) {
        registry.categories.set(category, new Set());
      }
      registry.categories.get(category).add(name);
    } catch (err) {
      const msg = err?.message || String(err);
      registry.errors.push({ file: fullPath, error: msg });
      console.error(`[LOADER] Command loading failed: ${fullPath}`, msg);
    }
  }
}

function loadCommands(dir, state = null, options = {}) {
  const rootDir = dir ? path.resolve(dir) : "";
  const fresh = options.reset === true;

  const registry =
    !fresh && state && typeof state === "object" && state.commands instanceof Map
      ? state
      : createEmptyRegistry(rootDir);

  if (fresh) {
    registry.commands.clear();
    registry.aliases.clear();
    registry.lookup.clear();
    registry.categories.clear();
    registry.sources.clear();
    registry.errors = [];
  }

  registry.rootDir = rootDir;
  if (!rootDir || !fs.existsSync(rootDir)) {
    registry.primaryCount = 0;
    registry.aliasCount = 0;
    registry.loadedAt = Date.now();
    return registry;
  }

  scanDirectory(rootDir, registry, 0, options.maxDepth ?? 5);

  registry.primaryCount = registry.commands.size;
  registry.aliasCount = registry.aliases.size;
  registry.loadedAt = Date.now();
  return registry;
}

function resolveCommand(registry, inputName = "") {
  const key = normalizeKey(inputName);
  if (!key || !registry) return null;
  if (registry.commands instanceof Map && registry.commands.has(key)) {
    return registry.commands.get(key);
  }
  if (registry.aliases instanceof Map && registry.aliases.has(key)) {
    const primary = registry.aliases.get(key);
    return registry.commands.get(primary) || null;
  }
  if (registry.lookup instanceof Map && registry.lookup.has(key)) {
    return registry.lookup.get(key);
  }
  return null;
}

function extractMessageText(msg) {
  const m = msg?.message || {};
  return (
    m.conversation ||
    m.extendedTextMessage?.text ||
    m.imageMessage?.caption ||
    m.videoMessage?.caption ||
    m.documentMessage?.caption ||
    m.buttonsResponseMessage?.selectedButtonId ||
    m.listResponseMessage?.singleSelectReply?.selectedRowId ||
    m.templateButtonReplyMessage?.selectedId ||
    ""
  );
}

function parseCommandInput(text = "", prefixes = DEFAULT_PREFIXES) {
  const trimmed = String(text || "").trim();
  if (!trimmed) return null;

  const list = Array.isArray(prefixes) && prefixes.length ? prefixes : DEFAULT_PREFIXES;
  const matchedPrefix = list.find((p) => p && trimmed.startsWith(p));
  if (!matchedPrefix) return null;

  const body = trimmed.slice(matchedPrefix.length).trim();
  if (!body) return null;

  const parts = body.split(/\s+/);
  const commandName = normalizeKey(parts.shift());
  if (!commandName) return null;

  const argsText = body.slice(commandName.length).trim();
  return {
    prefix: matchedPrefix,
    commandName,
    args: parts,
    argsText
  };
}

function createCommandRunner(options = {}) {
  const commandsDir = path.resolve(options.commandsDir || path.join(process.cwd(), "commands"));
  const prefixes = options.prefixes || DEFAULT_PREFIXES;
  const cacheTtlMs = Number.isFinite(Number(options.cacheTtlMs)) ? Number(options.cacheTtlMs) : 5000;
  const cooldowns = new Map();

  let registry = loadCommands(commandsDir, null, { reset: true });

  function getRegistry(forceReload = false) {
    const expired = cacheTtlMs === 0 || Date.now() - (registry.loadedAt || 0) > cacheTtlMs;
    if (forceReload || expired) {
      registry = loadCommands(commandsDir, null, { reset: true });
    }
    return registry;
  }

  async function executeMessage(sock, msg, extraCtx = {}) {
    if (!msg?.message) return false;
    if (msg?.key?.fromMe && !extraCtx.allowFromMe) return false;

    const jid = extraCtx.jid || msg?.key?.remoteJid;
    if (!jid) return false;

    const text = extractMessageText(msg);
    const activePrefixes = extraCtx.prefixes
      ? extraCtx.prefixes
      : extraCtx.prefix
        ? [extraCtx.prefix, ...prefixes]
        : prefixes;

    const parsed = parseCommandInput(text, activePrefixes);
    if (!parsed) return false;

    const reg = getRegistry(Boolean(extraCtx.forceReload));
    const command = resolveCommand(reg, parsed.commandName);
    if (!command) return false;

    const sender = msg?.key?.participant || msg?.key?.remoteJid || "";
    const senderNum = String(sender).split(":")[0].split("@")[0];
    const isGroup = jid.endsWith("@g.us");

    if (command.groupOnly && !isGroup) {
      await sock.sendMessage(jid, { text: "Yeh command sirf group mein chalegi." }, { quoted: msg }).catch(() => {});
      return true;
    }

    if (command.ownerOnly && typeof extraCtx.isOwner === "function" && !extraCtx.isOwner(sender, senderNum)) {
      await sock.sendMessage(jid, { text: "Yeh command sirf bot owner ke liye hai." }, { quoted: msg }).catch(() => {});
      return true;
    }

    if (command.cooldownMs > 0) {
      const cdKey = `${command.name}:${senderNum || jid}`;
      const until = cooldowns.get(cdKey) || 0;
      if (Date.now() < until) {
        return true;
      }
      cooldowns.set(cdKey, Date.now() + command.cooldownMs);
    }

    const ctx = {
      ...extraCtx,
      jid,
      sender,
      senderNum,
      isGroup,
      prefix: parsed.prefix,
      commandName: parsed.commandName,
      command: parsed.commandName,
      primaryName: command.name,
      args: parsed.args,
      argsText: parsed.argsText,
      text,
      registry: reg,
      commands: reg.lookup,
      commandMap: reg.commands
    };

    try {
      await command.execute(sock, msg, ctx);
    } catch (err) {
      console.error(`[CMD EXEC ERROR] ${parsed.commandName} (${command.__file}):`, err);
      await sock.sendMessage(
        jid,
        { text: `❌ Command error (\`.${parsed.commandName}\`): ${err?.message || "Unknown error"}` },
        { quoted: msg }
      ).catch(() => {});
    }

    return true;
  }

  return {
    getRegistry,
    reload: () => getRegistry(true),
    resolveCommand: (name) => resolveCommand(getRegistry(false), name),
    executeMessage
  };
}

module.exports = {
  DEFAULT_PREFIXES,
  createEmptyRegistry,
  loadCommands,
  resolveCommand,
  extractMessageText,
  parseCommandInput,
  createCommandRunner
};
