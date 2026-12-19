const config = require("../config");
const { isOwner, isGroupAdmin } = require("../lib/permissions");
const { handleMedia } = require("./media");

function extractText(msg) {
  const m = msg.message || {};
  return (
    m.conversation ||
    m.extendedTextMessage?.text ||
    m.imageMessage?.caption ||
    m.videoMessage?.caption ||
    ""
  ).trim();
}

function getSenderJid(msg) {
  return msg.key.participant || msg.key.remoteJid;
}

async function handleMessage(sock, msg, commands, runtime = {}) {
  const chatJid = msg.key.remoteJid;
  const senderJid = getSenderJid(msg);
  const text = extractText(msg);

  await handleMedia(sock, msg);

  const prefix = runtime.prefix || config.prefix;
  if (!text.startsWith(prefix)) return;

  const body = text.slice(prefix.length).trim();
  const [cmdName, ...args] = body.split(/\s+/);
  if (!cmdName) return;

  const cmd = commands.get(cmdName.toLowerCase());
  if (!cmd) return;

  const mode = (runtime.mode || config.mode || "public").toLowerCase();
  const owner = isOwner(senderJid);

  // Public mode: everyone can use commands; private/self restricts to owner
  if ((mode === "private" || mode === "self") && !owner) {
    return;
  }

  if (mode === "group" && !chatJid.endsWith("@g.us") && !owner) {
    await sock.sendMessage(
      chatJid,
      { text: "Yeh bot abhi sirf groups ke liye public hai." },
      { quoted: msg }
    );
    return;
  }

  if (cmd.ownerOnly && !owner) {
    await sock.sendMessage(
      chatJid,
      { text: "Yeh command sirf owner ke liye hai." },
      { quoted: msg }
    );
    return;
  }

  if (cmd.adminOnly && chatJid.endsWith("@g.us")) {
    const admin = await isGroupAdmin(sock, chatJid, senderJid);
    if (!admin && !owner) {
      await sock.sendMessage(
        chatJid,
        { text: "Yeh command sirf group admins ke liye hai." },
        { quoted: msg }
      );
      return;
    }
  }

  await cmd.execute({
    sock,
    msg,
    chatJid,
    senderJid,
    args,
    text,
    commands,
    runtime,
  });
}

module.exports = { handleMessage, extractText, getSenderJid };
