const config = require("../config");
const { extractText, getSenderJid } = require("../lib/functions");
const { isOwner, isGroupAdmin } = require("../lib/permissions");
const { handleMedia } = require("./media");

async function handleMessage(sock, msg, commands) {
  const chatJid = msg.key.remoteJid;
  const senderJid = getSenderJid(msg);
  const text = extractText(msg);

  await handleMedia(sock, msg);

  if (!text.startsWith(config.prefix)) return;

  const body = text.slice(config.prefix.length).trim();
  const [cmdName, ...args] = body.split(/\s+/);
  if (!cmdName) return;

  const cmd = commands.get(cmdName.toLowerCase());
  if (!cmd) return;

  if (cmd.ownerOnly && !isOwner(senderJid)) {
    await sock.sendMessage(chatJid, { text: "Yeh command sirf owner ke liye hai." }, { quoted: msg });
    return;
  }

  if (cmd.adminOnly && chatJid.endsWith("@g.us")) {
    const admin = await isGroupAdmin(sock, chatJid, senderJid);
    if (!admin && !isOwner(senderJid)) {
      await sock.sendMessage(chatJid, { text: "Yeh command sirf group admins ke liye hai." }, { quoted: msg });
      return;
    }
  }

  await cmd.execute({ sock, msg, chatJid, senderJid, args, text, commands });
}

module.exports = { handleMessage };
