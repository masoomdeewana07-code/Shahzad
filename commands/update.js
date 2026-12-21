// commands/update.js
const { execFile } = require("child_process");

module.exports = {
  name: "update",
  aliases: ["pull"],
  category: "owner",
  ownerOnly: true,
  description: "Check git status or pull latest repo updates",

  async execute(sock, msg, ctx) {
    const jid = ctx?.jid || msg?.key?.remoteJid;
    execFile("git", ["pull", "--ff-only"], { timeout: 30000 }, async (err, stdout, stderr) => {
      if (err) {
        await sock.sendMessage(
          jid,
          { text: `⚠️ Update failed: ${(stderr || err.message || "").slice(0, 300)}` },
          { quoted: msg }
        );
        return;
      }
      await sock.sendMessage(jid, { text: `✅ Update output:\n${(stdout || "Already up to date.").trim()}` }, { quoted: msg });
    });
  }
};
