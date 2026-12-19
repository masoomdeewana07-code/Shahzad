const fs = require("fs");
const path = require("path");

function loadCommands(dir, map = new Map()) {
  if (!fs.existsSync(dir)) return map;

  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const fullPath = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      loadCommands(fullPath, map);
    } else if (entry.isFile() && entry.name.endsWith(".js")) {
      const cmd = require(fullPath);
      if (cmd?.name) {
        map.set(cmd.name.toLowerCase(), cmd);
        for (const alias of cmd.aliases || []) {
          map.set(alias.toLowerCase(), cmd);
        }
      }
    }
  }
  return map;
}

module.exports = { loadCommands };
