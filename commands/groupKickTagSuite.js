const sleep = ms =>
  new Promise(resolve => setTimeout(resolve, ms));

function normalizeAddress(value = "") {
  const jid = String(value || "").trim();

  if (!jid) return "";

  const [user, server] = jid.split("@");

  if (!user || !server) return jid;

  return `${user.split(":")[0]}@${server}`;
}

function normalizePhone(value = "") {
  const jid = String(value || "").trim();

  if (!jid) return "";

  const user = jid.split("@")[0].split(":")[0];

  return user.replace(/\D/g, "");
}

function sameAddress(a = "", b = "") {
  const first = normalizeAddress(a);
  const second = normalizeAddress(b);

  return Boolean(first && second && first === second);
}

function samePhone(a = "", b = "") {
  const first = normalizePhone(a);
  const second = normalizePhone(b);

  return Boolean(
    first &&
    second &&
    first === second
  );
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
  const info = getContextInfo(msg);

  const mentioned =
    ctx.mentionedJid ||
    info.mentionedJid ||
    [];

  if (Array.isArray(mentioned) && mentioned.length) {
    return mentioned[0];
  }

  return (
    info.participant ||
    info.participantAlt ||
    null
  );
}

function getSenderAliases(msg, ctx = {}) {
  const key = msg?.key || {};

  return [
    ctx.senderJid,
    ctx.senderAltJid,
    key.participant,
    key.participantAlt
  ].filter(Boolean);
}

function participantMatches(participant, aliases) {
  if (!participant || !Array.isArray(aliases)) {
    return false;
  }

  const participantIds = [
    participant.id,
    participant.lid
  ].filter(Boolean);

  // Exact JID/LID matching
  for (const participantId of participantIds) {
    if (
      aliases.some(alias =>
        sameAddress(alias, participantId)
      )
    ) {
      return true;
    }
  }

  // Phone matching only against known phone-number fields.
  const knownPhoneFields = [
    participant.phoneNumber
  ].filter(Boolean);

  for (const phone of knownPhoneFields) {
    if (
      aliases.some(alias =>
        samePhone(alias, phone)
      )
    ) {
      return true;
    }
  }

  return false;
}

function findParticipant(participants, aliases) {
  return participants.find(participant =>
    participantMatches(participant, aliases)
  ) || null;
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
      sock.sendMessage(
        jid,
        { text },
        { quoted: msg }
      );

    const sendMentions = async (text, mentions) =>
      sock.sendMessage(
        jid,
        { text, mentions },
        { quoted: msg }
      );

    if (!jid.endsWith("@g.us")) {
      return send(
        "This command works only in WhatsApp groups."
      );
    }

    const cmd = String(
      ctx.commandName || ctx.command || "k"
    )
      .toLowerCase()
      .replace(/^\./, "");

    try {
      const meta = await sock.groupMetadata(jid);

      const participants = Array.isArray(meta.participants)
        ? meta.participants
        : [];

      const botAliases = [
        sock.user?.id,
        sock.user?.lid
      ].filter(Boolean);

      const senderAliases = getSenderAliases(msg, ctx);

      const botParticipant = findParticipant(
        participants,
        botAliases
      );

      const senderParticipant = findParticipant(
        participants,
        senderAliases
      );

      const botIsAdmin = isAdmin(botParticipant);
      const senderIsAdmin = isAdmin(senderParticipant);

      const groupOwner = meta.owner || meta.subjectOwner || "";

      // KICK ALL - DISABLED
      if (cmd === "kickall") {
        return send(
          "Bulk member removal is disabled.\n\n" +
          "Use `.kick @user` to moderate one member at a time."
        );
      }

      // TAG ALL
      if (
        [
          "tagall",
          "tagallnum",
          "taglines",
          "listall",
          "mentionall"
        ].includes(cmd)
      ) {
        if (!senderIsAdmin) {
          return send(
            "Only group admins can use Tag All."
          );
        }

        const members = participants
          .map(p => p.id)
          .filter(Boolean);

        if (!members.length) {
          return send("No group members found.");
        }

        const note = String(ctx.argsText || "").trim();
        const chunkSize = 40;

        for (
          let i = 0;
          i < members.length;
          i += chunkSize
        ) {
          const chunk = members.slice(
            i,
            i + chunkSize
          );

          const lines = chunk.map(
            (user, index) =>
              `${i + index + 1}. @${normalizePhone(user)}`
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
      if (
        cmd === "admins" ||
        cmd === "tagadmins"
      ) {
        const admins = participants.filter(isAdmin);

        if (!admins.length) {
          return send("No group admins found.");
        }

        const chunkSize = 40;

        for (
          let i = 0;
          i < admins.length;
          i += chunkSize
        ) {
          const chunk = admins.slice(
            i,
            i + chunkSize
          );

          const mentions = chunk
            .map(p => p.id)
            .filter(Boolean);

          const lines = chunk.map(
            (p, index) =>
              `${i + index + 1}. @${normalizePhone(p.id)}`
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
        return send(
          "Only group admins can remove members."
        );
      }

      if (!botIsAdmin) {
        return send(
          "Please make SHAHZAD MD a group admin first."
        );
      }

      const target = extractTarget(msg, ctx);

      if (!target) {
        return send(
          "Please reply to a member's message or mention them.\n\n" +
          "Example: `.kick @user`"
        );
      }

      if (
        botAliases.some(id =>
          sameAddress(id, target)
        )
      ) {
        return send("The bot cannot remove itself.");
      }

      if (sameAddress(target, groupOwner)) {
        return send("The group owner cannot be removed.");
      }

      const targetParticipant = findParticipant(
        participants,
        [target]
      );

      if (!targetParticipant) {
        return send(
          "This member is not in the group."
        );
      }

      if (isAdmin(targetParticipant)) {
        return send(
          "This member is a group admin. " +
          "Their admin role must be changed by the group owner first."
        );
      }

      if (!targetParticipant.id) {
        return send(
          "Could not identify this member's group ID."
        );
      }

      if (cmd === "kickwarn") {
        await sendMentions(
          `Warning: @${normalizePhone(targetParticipant.id)} has received a group warning.`,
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
          `@${normalizePhone(targetParticipant.id)} was removed from the group.`,
          [targetParticipant.id]
        );
      }

    } catch (error) {
      console.error(
        "[GROUP KICK TAG SUITE ERROR]",
        error
      );

      await send(
        "Group command failed. Check bot permissions and group connection."
      ).catch(() => {});
    }
  }
};
