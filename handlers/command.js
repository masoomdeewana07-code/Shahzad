const fs = require("fs");
const path = require("path");

function loadCommands(dir, state = null) {
  const registry =
    state && typeof state === "object" && state.commands instanceof Map
      ? state
      : {
          commands: new Map(),
          aliases: new Map(),
          primaryCount: 0,
          errors: []
        };

  if (!dir || !fs.existsSync(dir)) {
    return registry;
  }

  const rootDir = path.resolve(dir);
  let entries = [];
  try {
    entries = fs.readdirSync(rootDir, { withFileTypes: true });
  } catch (err) {
    registry.errors.push({ file: rootDir, error: err?.message || String(err) });
    return registry;
  }

  for (const entry of entries) {
    const fullPath = path.join(rootDir, entry.name);

    if (entry.isDirectory()) {
      loadCommands(fullPath, registry);
      continue;
    }

    if (!entry.isFile() || !entry.name.endsWith(".js")) {
      continue;
    }

    try {
      delete require.cache[require.resolve(fullPath)];
      const raw = require(fullPath);
      const command = raw?.default || raw;

      if (!command?.name || typeof command.execute !== "function") {
        console.warn(`[LOADER] Invalid command file: ${fullPath}`);
        continue;
      }

      const name = String(command.name).trim().toLowerCase();
      if (!name) continue;

      if (registry.commands.has(name)) {
        console.warn(`[LOADER] Duplicate primary command skipped: ${name} (${fullPath})`);
        continue;
      }

      const normalized = {
        ...command,
        name,
        category: String(command.category || "Extra Utility").trim(),
        aliases: []
      };

      for (const rawAlias of command.aliases || []) {
        const alias = String(rawAlias || "").trim().toLowerCase();
        if (!alias || alias === name) continue;

        if (registry.commands.has(alias) || registry.aliases.has(alias)) {
          console.warn(`[LOADER] Duplicate alias skipped: ${alias} on ${name}`);
          continue;
        }

        registry.aliases.set(alias, name);
        normalized.aliases.push(alias);
      }

      registry.commands.set(name, normalized);
      registry.primaryCount = registry.commands.size;
    } catch (err) {
      const msg = err?.message || String(err);
      registry.errors.push({ file: fullPath, error: msg });
      console.error(`[LOADER] Command loading failed: ${fullPath}`, msg);
    }
  }

  registry.primaryCount = registry.commands.size;
  return registry;
}

module.exports = {
  loadCommands
};
