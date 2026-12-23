
const { execFile } = require("child_process");

module.exports = {
  name: "update",
  aliases: ["pull"],
  category: "owner",
  ownerOnly: true,

  description: "Check Git status or pull latest repository updates",

  async execute(sock, msg, ctx = {}) {
    const jid = ctx?.jid || msg?.key?.remoteJid;
    if (!jid) return;

    const send = async text => {
      return sock.sendMessage(
        jid,
        { text },
        { quoted: msg }
      );
    };

    try {
      await send("🔄 Checking repository update...");

      execFile(
        "git",
        ["pull", "--ff-only"],
        {
          cwd: process.cwd(),
          timeout: 30000,
          maxBuffer: 1024 * 1024
        },
        async (err, stdout, stderr) => {
          try {
            if (err) {
              console.error("[UPDATE ERROR]", err, stderr);

              await send(
                "⚠️ Git update failed.\n\n" +
                `${String(stderr || err.message || "Unknown error").slice(0, 500)}`
              );
              return;
            }

            const output = String(
              stdout || "Already up to date."
            ).trim();

            await send(
              "✅ *GIT UPDATE RESULT*\n\n" +
              `${output.slice(0, 1500)}\n\n` +
              "SHAHZAD MD"
            );
          } catch (sendError) {
            console.error("[UPDATE SEND ERROR]", sendError);
          }
        }
      );

    } catch (error) {
      console.error("[UPDATE COMMAND ERROR]", error);

      await send(
        "❌ Unable to run Git update."
      );
    }
  }
};
