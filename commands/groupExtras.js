
const warnings = new Map();

function normalizeJid(jid = "") {
  return String(jid).split(":")[0];
}

function isAdmin(participant) {
  return ["admin", "superadmin"].includes(
    participant?.admin
  );
}

function getTarget(msg) {
  const context =
    msg?.message?.extendedTextMessage?.contextInfo ||
    msg?.message?.imageMessage?.contextInfo ||
    msg?.message?.videoMessage?.contextInfo ||
    {};

  return (
    context.mentionedJid?.[0] ||
    context.participant ||
    null
  );
}

module.exports = {
  name: "rules",
  aliases: ["invitelink", "warn"],
  category: "group",
  description: "Group rules, invite link, and warning system",

  async execute(sock, msg, ctx = {}) {
    const jid = ctx?.jid || msg?.key?.remoteJid;
    if (!jid) return;

    const cmd = String(
      ctx?.commandName || "rules"
    ).toLowerCase();

    const isGroup = jid.endsWith("@g.us");

    const send = async (text, extra = {}) => {
      return sock.sendMessage(
        jid,
        { text, ...extra },
        { quoted: msg }
      );
    };

    try {
      // GROUP RULES
      if (cmd === "rules") {
        const rulesText =
          process.env.GROUP_RULES ||
          [
            "╭━━〔 📜 GROUP RULES 〕━━╮",
            "",
            "1. No spam or unnecessary links.",
            "2. Respect all group members.",
            "3. Use bot commands responsibly.",
            "4. Follow group admin instructions.",
            "5. Keep the group friendly.",
            "",
            "╰━━━━━━━━━━━━━━━━━━━━╯",
            "SHAHZAD MD"
          ].join("\n");

        return send(rulesText);
      }

      // GROUP INVITE LINK
      if (cmd === "invitelink") {
        if (!isGroup) {
          return send(
            "❌ This command only works in groups."
          );
        }

        const metadata = await sock.groupMetadata(jid);
        const botJid = normalizeJid(sock.user?.id);

        const botParticipant =
          metadata.participants?.find(
            p => normalizeJid(p.id) === botJid
          );

        if (!isAdmin(botParticipant)) {
          return send(
            "❌ The bot must be a group admin to get the invite link."
          );
        }

        const code = await sock.groupInviteCode(jid);

        return send(
          `🔗 *GROUP INVITE LINK*\n\nhttps://chat.whatsapp.com/${code}`
        );
      }

      // WARN SYSTEM
      if (cmd === "warn") {
        if (!isGroup) {
          return send(
            "❌ Warning command only works in groups."
          );
        }

        const metadata = await sock.groupMetadata(jid);
        const sender =
          msg?.key?.participant ||
          msg?.key?.remoteJid;

        const senderParticipant =
          metadata.participants?.find(
            p => normalizeJid(p.id) === normalizeJid(sender)
          );

        if (!isAdmin(senderParticipant)) {
          return send(
            "❌ Only group admins can warn members."
          );
        }

        const mentioned = getTarget(msg);

        if (!mentioned) {
          return send(
            "⚠️ Mention or reply to the member you want to warn."
          );
        }

        const targetParticipant =
          metadata.participants?.find(
            p => normalizeJid(p.id) === normalizeJid(mentioned)
          );

        if (!targetParticipant) {
          return send(
            "❌ That member is not in this group."
          );
        }

        if (isAdmin(targetParticipant)) {
          return send(
            "❌ Group admins cannot be warned with this command."
          );
        }

        const key = `${jid}:${normalizeJid(mentioned)}`;
        const count = (warnings.get(key) || 0) + 1;

        warnings.set(key, count);

        const remaining = Math.max(0, 3 - count);

        return send(
          `⚠️ *GROUP WARNING*\n\n` +
          `Member: @${mentioned.split("@")[0]}\n` +
          `Warnings: *${count}/3*\n` +
          `Remaining before limit: *${remaining}*\n\n` +
          `Please follow the group rules.\n\n` +
          `— SHAHZAD MD`,
          { mentions: [mentioned] }
        );
      }

    } catch (error) {
      console.error("[RULES COMMAND ERROR]", error);

      return send(
        "❌ Command failed. Please check bot admin permissions and try again."
      );
    }
  }
};
