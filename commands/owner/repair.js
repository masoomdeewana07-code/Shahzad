const fs = require("fs");
const path = require("path");
const {
  BACKUP_DIR,
  createOrUpdateCommand,
  scanAndRepairCommands,
  findCommandFile
} = require("../../lib/botRepair");

module.exports = {
  name: "repair",
  aliases: ["fixbot", "addcmd"],
  category: "owner",
  ownerOnly: true,
  description: "Repair broken commands, add new commands, backup/reload live",

  async execute(sock, msg, ctx = {}) {
    const jid = ctx?.jid || msg?.key?.remoteJid;
    if (!jid) return;

    const raw = (ctx?.args || []).join(" ").trim();
    const [sub, ...rest] = raw ? raw.split(/\s+/) : ["scan"];
    const action = sub.toLowerCase();

    const registry = ctx?.registry || ctx?.commands;
    const map = registry?.commands instanceof Map ? registry.commands : registry;

    try {
      if (action === "scan" || action === "all") {
        const rep = scanAndRepairCommands(map);
        const lines = [
          "🛠️ *SHAHZAD MD — Repair Report*",
          `• Checked: ${rep.checked} | Reloaded: ${rep.reloaded}`,
          `• Broken: ${rep.broken.length}`,
          `• Duplicates: ${rep.duplicates.length}`
        ];
        for (const b of rep.broken.slice(0, 5)) lines.push(`  - ❌ ${b.file}: ${b.error}`);
        for (const d of rep.duplicates.slice(0, 5)) lines.push(`  - ⚠️ dup ${d.name}`);
        return sock.sendMessage(jid, { text: lines.join("\n") }, { quoted: msg });
      }

      if (action === "add" || action === "set") {
        const cmdName = rest[0];
        const replyText = rest.slice(1).join(" ");
        if (!cmdName || !replyText) {
          return sock.sendMessage(
            jid,
            { text: "استعمال: `.repair add <cmdName> <reply text>`" },
            { quoted: msg }
          );
        }
        const filePath = createOrUpdateCommand(cmdName, replyText);
        const rep = scanAndRepairCommands(map);
        return sock.sendMessage(
          jid,
          { text: `✅ کمانڈ محفوظ اور لائیو لوڈ ہو گئی: *${path.basename(filePath)}* (Reloaded: ${rep.reloaded})` },
          { quoted: msg }
        );
      }

      if (action === "info" && rest[0]) {
        const found = findCommandFile(rest[0]);
        return sock.sendMessage(
          jid,
          { text: found ? `📄 File: \`${found}\`` : "❌ کمانڈ فائل نہیں ملی۔" },
          { quoted: msg }
        );
      }

      if (action === "restore" && rest[0]) {
        const targetName = rest[0].toLowerCase().replace(/\.js$/i, "");
        if (!fs.existsSync(BACKUP_DIR)) {
          return sock.sendMessage(jid, { text: "❌ کوئی بیک اپ موجود نہیں۔" }, { quoted: msg });
        }
        const baks = fs
          .readdirSync(BACKUP_DIR)
          .filter((f) => f.startsWith(`${targetName}.js.`) && f.endsWith(".bak"))
          .sort()
          .reverse();
        if (!baks.length) {
          return sock.sendMessage(jid, { text: "❌ اس کمانڈ کا بیک اپ نہیں ملا۔" }, { quoted: msg });
        }
        const dest = findCommandFile(targetName) || path.join(process.cwd(), "commands", `${targetName}.js`);
        fs.copyFileSync(path.join(BACKUP_DIR, baks[0]), dest);
        const rep = scanAndRepairCommands(map);
        return sock.sendMessage(
          jid,
          { text: `♻️ Restored *${baks[0]}* (Reloaded: ${rep.reloaded})` },
          { quoted: msg }
        );
      }

      await sock.sendMessage(
        jid,
        {
          text: [
            "🛠️ *Repair Commands:*",
            "`.repair scan` — تمام کمانڈز چیک و ری لوڈ",
            "`.repair add <name> <text>` — نئی کمانڈ بنائیں/اپڈیٹ کریں",
            "`.repair info <name>` — فائل کا پاتھ دیکھیں",
            "`.repair restore <name>` — آخری بیک اپ واپس لائیں"
          ].join("\n")
        },
        { quoted: msg }
      );
    } catch (err) {
      await sock.sendMessage(jid, { text: `⚠️ ${err.message}` }, { quoted: msg });
    }
  }
};
