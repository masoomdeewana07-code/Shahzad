const fs = require("fs");
const path = require("path");

function loadCommands(dir, map = new Map()) {
  if (!fs.existsSync(dir)) {
    return map;
  }

  const entries = fs.readdirSync(dir, {
    withFileTypes: true
  });

  for (const entry of entries) {
    const fullPath = path.join(
      dir,
      entry.name
    );

    if (entry.isDirectory()) {
      loadCommands(fullPath, map);
      continue;
    }

    if (
      !entry.isFile() ||
      !entry.name.endsWith(".js")
    ) continue;

    try {
      const command = require(fullPath);

      if (!command?.name || typeof command.execute !== "function") {
        console.warn(
          `Invalid command file: ${fullPath}`
        );
        continue;
      }

      map.set(
        command.name.toLowerCase(),
        command
      );

      for (const alias of command.aliases || []) {
        map.set(
          String(alias).toLowerCase(),
          command
        );
      }

    } catch (err) {
      console.error(
        `Command loading failed: ${fullPath}`,
        err.message
      );
    }
  }

  return map;
}

module.exports = {
  loadCommands
};
