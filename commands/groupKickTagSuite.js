
const sleep = ms =>
  new Promise(resolve => setTimeout(resolve, ms));

function normalizeJid(jid = "") {
  return String(jid || "")
    .split(":")[0]
    .split("@")[0]
    .replace(/\D/g, "");
}

function sameUser(a = "", b = "") {
  const first = normalizeJid(a);
  const second = normalizeJid(b);
  return Boolean(first && second && first === second);
}

function isAdmin(participant) {
  return (
    participant?.admin === "admin" ||
    participant?.admin === "superadmin"
  );
}

function getContextInfo(msg) {
  const message = msg?.message || {};
  const types = [
    "extendedTextMessage",
    "imageMessage",
    "videoMessage",
    "documentMessage",
    "stickerMessage"
  ];

  for (const type of types) {
    const info = message[type]?.contextInfo;
    if (info) return info;
  }

  return {};
}

function extractTarget(msg, ctx = {}) {
  const mentioned =
    ctx.mentionedJid ||
    getContextInfo(msg).mentionedJid ||
    [];

  if (Array.isArray(mentioned) && mentioned.length) {
    return mentioned[0];
  }

  return getContextInfo(msg).participant || null;
}

module.exports = {
  name: "k",

  aliases: [
    "kick",
    "remove",
    "rk",
    "tagall",
    "tagallnum",
    "taglines",
    "listall",
    "mentionall",
    "admins",
    "tagadmins",
    "kickwarn",
    "ghostkick",
    "kickall"
  ],

  category: "group",
  description: "Group tagging, admin listing and member moderation",

  async execute(sock, msg, ctx = {}) {
    const jid = ctx.jid || msg?.key?.remoteJid;

    if (!jid) return;

    const send = async text =>
      sock.sendMessage(jid, { text }, { quoted: msg });

    const sendMentions = async (text, mentions) =>
      sock.sendMessage(
        jid,
        { text, mentions },
        { quoted: msg }
      );

    if (!jid.endsWith("@g.us")) {
      return send("This command works only in WhatsApp groups.");
    }

    const cmd = String(
      ctx.commandName || ctx.command || "k"
    ).toLowerCase().replace(/^\./, "");

    try {
      const meta = await sock.groupMetadata(jid);

      const participants = Array.isArray(meta.participants)
        ? meta.participants
        : [];

      const botIds = [
        sock.user?.id,
        sock.user?.lid
      ].filter(Boolean);

      const sender =
        ctx.senderJid ||
        msg?.key?.participant ||
        "";

      const botParticipant = participants.find(p =>
        botIds.some(id => sameUser(p.id, id))
      );

      const senderParticipant = participants.find(p =>
        sameUser(p.id, sender)
      );

      const botIsAdmin = isAdmin(botParticipant);
      const senderIsAdmin = isAdmin(senderParticipant);

      const groupOwner = meta.owner || meta.subjectOwner || "";

      // KICK ALL
      if (cmd === "kickall") {
        if (!senderIsAdmin) {
          return send("Only group admins can use Kick All.");
        }

        if (!botIsAdmin) {
          return send("Please make SHAHZAD MD a group admin first.");
        }

        const targets = participants.filter(p =>
          p?.id &&
          !isAdmin(p) &&
          !sameUser(p.id, groupOwner) &&
          !botIds.some(id => sameUser(p.id, id))
        );

        if (!targets.length) {
          return send("No removable members were found.");
        }

        const confirmation = String(ctx.argsText || "")
          .trim()
          .toLowerCase();

        if (confirmation !== "confirm") {
          return send(
            "SHAHZAD MD KICK ALL\n\n" +
            `Group: ${meta.subject || "Group"}\n` +
            `Removable members: ${targets.length}\n\n` +
            "This action will remove all eligible non-admin members.\n" +
            "Group admins, the group owner and the bot are excluded.\n\n" +
            "To confirm, send:\n" +
            "`.kickall confirm`"
          );
        }

        await send(
          `Kick All started.\nEligible members: ${targets.length}\nPlease wait...`
        );

        let removed = 0;
        let failed = 0;
        const chunkSize = 5;

        for (let i = 0; i < targets.length; i += chunkSize) {
          const chunk = targets
            .slice(i, i + chunkSize)
            .map(p => p.id);

          try {
            await sock.groupParticipantsUpdate(
              jid,
              chunk,
              "remove"
            );

            removed += chunk.length;
          } catch (error) {
            failed += chunk.length;
            console.error(
              "[KICK ALL BATCH ERROR]",
              error?.message || error
            );
          }

          if (i + chunkSize < targets.length) {
            await sleep(1200);
          }
        }

        return send(
          "KICK ALL FINISHED\n\n" +
          `Successfully processed: ${removed}\n` +
          `Failed batches: ${failed}\n\n` +
          "Admins and protected members were not targeted."
        );
      }

      // TAG ALL
      if ([
        "tagall",
        "tagallnum",
        "taglines",
        "listall",
        "mentionall"
      ].includes(cmd)) {
        if (!senderIsAdmin) {
          return send("Only group admins can use Tag All.");
        }

        const members = participants
          .map(p => p.id)
          .filter(Boolean);

        if (!members.length) {
          return send("No group members found.");
        }

        const note = String(ctx.argsText || "").trim();
        const chunkSize = 40;

        for (let i = 0; i < members.length; i += chunkSize) {
          const chunk = members.slice(i, i + chunkSize);

          const lines = chunk.map(
            (user, index) =>
              `${i + index + 1}. @${normalizeJid(user)}`
          );

          const header = i === 0
            ? `SHAHZAD MD TAG ALL\n` +
              `Group: ${meta.subject || "Group"}\n` +
              `Members: ${members.length}\n` +
              (note ? `Note: ${note}\n` : "") +
              "\n"
            : "TAG ALL — CONTINUED\n\n";

          await sendMentions(
            header + lines.join("\n"),
            chunk
          );

          if (i + chunkSize < members.length) {
            await sleep(700);
          }
        }

        return;
      }

      // ADMIN LIST
      if (cmd === "admins" || cmd === "tagadmins") {
        const admins = participants.filter(isAdmin);

        if (!admins.length) {
          return send("No group admins found.");
        }

        const chunkSize = 40;

        for (let i = 0; i < admins.length; i += chunkSize) {
          const chunk = admins.slice(i, i + chunkSize);
          const mentions = chunk.map(p => p.id);

          const lines = chunk.map(
            (p, index) =>
              `${i + index + 1}. @${normalizeJid(p.id)}`
          );

          await sendMentions(
            `SHAHZAD MD GROUP ADMINS\n\n${lines.join("\n")}`,
            mentions
          );

          if (i + chunkSize < admins.length) {
            await sleep(500);
          }
        }

        return;
      }

      // INDIVIDUAL KICK
      const removalCommands = [
        "k",
        "kick",
        "remove",
        "rk",
        "kickwarn",
        "ghostkick"
      ];

      if (!removalCommands.includes(cmd)) {
        return send("Unknown group command.");
      }

      if (!senderIsAdmin) {
        return send("Only group admins can remove members.");
      }

      if (!botIsAdmin) {
        return send("Please make SHAHZAD MD a group admin first.");
      }

      const target = extractTarget(msg, ctx);

      if (!target) {
        return send(
          "Please reply to a member's message or mention them.\n\n" +
          "Example: `.kick @user`"
        );
      }

      if (botIds.some(id => sameUser(target, id))) {
        return send("The bot cannot remove itself.");
      }

      if (sameUser(target, groupOwner)) {
        return send("The group owner cannot be removed.");
      }

      const targetParticipant = participants.find(p =>
        sameUser(p.id, target)
      );

      if (!targetParticipant) {
        return send("This member is not in the group.");
      }

      if (isAdmin(targetParticipant)) {
        return send(
          "This member is a group admin. " +
          "Their admin role must be changed by the group owner first."
        );
      }

      if (cmd === "kickwarn") {
        await sendMentions(
          `Warning: @${normalizeJid(targetParticipant.id)} has received a group warning.`,
          [targetParticipant.id]
        );

        await sleep(800);
      }

      await sock.groupParticipantsUpdate(
        jid,
        [targetParticipant.id],
        "remove"
      );

      if (cmd !== "ghostkick") {
        await sendMentions(
          `@${normalizeJid(targetParticipant.id)} was removed from the group.`,
          [targetParticipant.id]
        );
      }

    } catch (error) {
      console.error("[GROUP KICK TAG SUITE ERROR]", error);

      await send(
        "Group command failed. Check bot permissions and group connection."
      ).catch(() => {});
    }
  }
};
