
function normalizeNumber(value = "") {
  return String(value)
    .split("@")[0]
    .split(":")[0]
    .replace(/\D/g, "");
}

function extractTargetJid(msg, ctx = {}) {
  const context =
    msg?.message?.extendedTextMessage?.contextInfo ||
    msg?.message?.imageMessage?.contextInfo ||
    msg?.message?.videoMessage?.contextInfo ||
    {};

  // Mentioned user
  const mentioned = context.mentionedJid?.[0];
  if (mentioned) return mentioned;

  // Replied user
  if (context.participant) {
    return context.participant;
  }

  // Number supplied with command
  const argsText = String(
    ctx.argsText ||
    (Array.isArray(ctx.args) ? ctx.args.join(" ") : "")
  ).trim();

  const number = normalizeNumber(argsText);

  if (number.length >= 7) {
    return `${number}@s.whatsapp.net`;
  }

  // Default: current chat or own profile
  if (msg?.key?.fromMe && msg?.key?.remoteJid) {
    return msg.key.remoteJid;
  }

  return ctx.senderJid ||
    msg?.key?.participant ||
    msg?.key?.remoteJid;
}

module.exports = {
  name: "dp",
  aliases: ["pp", "profilepic", "getdp"],
  category: "tools",
  description: "Get a WhatsApp profile picture",

  async execute(sock, msg, ctx = {}) {
    const jid = ctx.jid || msg?.key?.remoteJid;
    if (!jid) return;

    try {
      const targetJid = extractTargetJid(msg, ctx);

      if (!targetJid) {
        throw new Error("Unable to identify the target user.");
      }

      let imageUrl = null;

      try {
        imageUrl = await sock.profilePictureUrl(
          targetJid,
          "image"
        );
      } catch (_) {
        try {
          imageUrl = await sock.profilePictureUrl(
            targetJid,
            "preview"
          );
        } catch (_) {
          imageUrl = null;
        }
      }

      if (!imageUrl) {
        await sock.sendMessage(
          jid,
          {
            text: "No profile picture is available. The user may have restricted their privacy settings."
          },
          { quoted: msg }
        );
        return;
      }

      const isGroup = targetJid.endsWith("@g.us");
      const number = targetJid.split("@")[0];

      await sock.sendMessage(
        jid,
        {
          image: { url: imageUrl },
          caption: isGroup
            ? "GROUP PROFILE PICTURE"
            : `PROFILE PICTURE\nUser: ${number}`,
          mentions: isGroup ? [] : [targetJid]
        },
        { quoted: msg }
      );

    } catch (error) {
      console.error("[DP COMMAND ERROR]", error);

      await sock.sendMessage(
        jid,
        {
          text: `DP command failed: ${error?.message || "Unknown error"}`
        },
        { quoted: msg }
      ).catch(() => {});
    }
  }
};
