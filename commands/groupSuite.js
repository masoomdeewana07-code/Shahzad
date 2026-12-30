const {
  loadStore,
  saveStore
} = require("../lib/groupGuard");

const {
  getScopeKey
} = require("../lib/antiLink");

function normalizeId(jid = "") {
  return String(jid || "")
    .split(":")[0]
    .split("@")[0]
    .replace(/\D/g, "");
}

function isAdmin(participant) {
  return (
    participant?.admin === "admin" ||
    participant?.admin === "superadmin"
  );
}

function getTarget(msg, ctx) {
  const info =
    msg?.message?.extendedTextMessage?.contextInfo ||
    msg?.message?.imageMessage?.contextInfo ||
    msg?.message?.videoMessage?.contextInfo ||
    {};

  return (
    ctx?.mentionedJid?.[0] ||
    info?.mentionedJid?.[0] ||
    info?.participant ||
    null
  );
}

async function getMeta(sock, jid) {
  return sock.groupMetadata(jid);
}

async function requireBotAdmin(sock, jid, msg) {
  try {
    const meta = await getMeta(sock, jid);

    const botIds = [
      sock?.user?.id,
      sock?.user?.lid
    ].map(normalizeId).filter(Boolean);

    const botAdmin = (meta.participants || []).some(p =>
      botIds.includes(normalizeId(p.id)) && isAdmin(p)
    );

    if (botAdmin) return true;

  } catch (error) {
    console.error("[GROUP BOT ADMIN ERROR]", error);
  }

  await sock.sendMessage(
    jid,
    {
      text: "Permission denied. Please make SHAHZAD MD a group admin first."
    },
    { quoted: msg }
  );

  return false;
}

async function requireSenderAdmin(sock, jid, msg, ctx) {
  try {
    const meta = await getMeta(sock, jid);

    const sender = normalizeId(
      ctx?.senderJid ||
      msg?.key?.participant ||
      msg?.participant ||
      ""
    );

    const allowed =
      normalizeId(meta.owner || "") === sender ||
      (meta.participants || []).some(p =>
        normalizeId(p.id) === sender && isAdmin(p)
      );

    if (allowed) return meta;

  } catch (error) {
    console.error("[GROUP SENDER ADMIN ERROR]", error);
  }

  await sock.sendMessage(
    jid,
    {
      text: "Permission denied. Only group admins can use this command."
    },
    { quoted: msg }
  );

  return null;
}

module.exports = {
  name: "antilink",

  aliases: [
    "warn",
    "unwarn",
    "warns",
    "ban",
    "unban",
    "promote",
    "demote",
    "open",
    "close",
    "glink",
    "revoke",
    "hidetag"
  ],

  ownerOnly: false,
  category: "group",
  description: "Group moderation and anti-link settings",

  async execute(sock, msg, ctx = {}) {
    const jid = ctx.jid || msg?.key?.remoteJid;
    if (!jid) return;

    const cmd = String(
      ctx.commandName || "antilink"
    ).toLowerCase().replace(/^\./, "");

    const argsText = String(
      ctx.argsText ||
      (ctx.args || []).join(" ") ||
      ""
    ).trim();

    if (!jid.endsWith("@g.us")) {
      return sock.sendMessage(
        jid,
        {
          text: "This command can only be used inside groups."
        },
        { quoted: msg }
      );
    }

    try {
      const store = loadStore() || {};

      store.antilink ||= {};
      store.warns ||= {};
      store.warnings ||= {};

      // Anti-link settings
      if (cmd === "antilink") {
        const meta = await requireSenderAdmin(
          sock,
          jid,
          msg,
          ctx
        );

        if (!meta) return;

        const scope = getScopeKey(
          ctx.sessionId,
          jid
        );

        const action = argsText.toLowerCase();
        const enabled = Boolean(store.antilink[scope]);

        if (
          action === "on" &&
          !(await requireBotAdmin(sock, jid, msg))
        ) {
          return;
        }

        if (action === "status" || !action) {
          const warningCount = Object.keys(store.warnings)
            .filter(key => key.startsWith(`${scope}:`))
            .length;

          return sock.sendMessage(
            jid,
            {
              text:
                `Anti-link: ${enabled ? "ON" : "OFF"}\n` +
                `Warning records: ${warningCount}\n` +
                "Usage: .antilink on/off/status/reset"
            },
            { quoted: msg }
          );
        }

        if (action === "reset") {
          for (const key of Object.keys(store.warnings)) {
            if (key.startsWith(`${scope}:`)) {
              delete store.warnings[key];
            }
          }

          await saveStore(store);

          return sock.sendMessage(
            jid,
            {
              text: "Anti-link warning records for this session have been reset."
            },
            { quoted: msg }
          );
        }

        if (action !== "on" && action !== "off") {
          return sock.sendMessage(
            jid,
            {
              text: "Usage: .antilink on/off/status/reset"
            },
            { quoted: msg }
          );
        }

        store.antilink[scope] = action === "on";

        await saveStore(store);

        return sock.sendMessage(
          jid,
          {
            text: action === "on"
              ? "Anti-link protection is enabled for this session and group."
              : "Anti-link protection is disabled for this session and group."
          },
          { quoted: msg }
        );
      }

      // Other group commands require sender admin
      const meta = await requireSenderAdmin(
        sock,
        jid,
        msg,
        ctx
      );

      if (!meta) return;

      // Open / Close group
      if (cmd === "open" || cmd === "close") {
        if (!(await requireBotAdmin(sock, jid, msg))) return;

        await sock.groupSettingUpdate(
          jid,
          cmd === "open"
            ? "not_announcement"
            : "announcement"
        );

        return sock.sendMessage(
          jid,
          {
            text: cmd === "open"
              ? "Group is now open for all members."
              : "Group is now admin-only."
          },
          { quoted: msg }
        );
      }

      // Get group invite link
      if (cmd === "glink") {
        if (!(await requireBotAdmin(sock, jid, msg))) return;

        const code = await sock.groupInviteCode(jid);

        return sock.sendMessage(
          jid,
          {
            text: `GROUP INVITE LINK:\nhttps://chat.whatsapp.com/${code}`
          },
          { quoted: msg }
        );
      }

      // Revoke group invite link
      if (cmd === "revoke") {
        if (!(await requireBotAdmin(sock, jid, msg))) return;

        const code = await sock.groupRevokeInvite(jid);

        return sock.sendMessage(
          jid,
          {
            text: `NEW GROUP INVITE LINK:\nhttps://chat.whatsapp.com/${code}`
          },
          { quoted: msg }
        );
      }

      // Hide tag
      if (cmd === "hidetag") {
        const mentions = (meta.participants || []).map(p => p.id);

        return sock.sendMessage(
          jid,
          {
            text: argsText || "Announcement",
            mentions
          },
          { quoted: msg }
        );
      }

      // Show warning list
      if (cmd === "warns") {
        const entries = Object.entries(
          store.warns[jid] || {}
        ).filter(([, count]) => Number(count) > 0);

        const lines = entries.map(
          ([user, count], index) =>
            `${index + 1}. @${user.split("@")[0]} — ${count}`
        );

        return sock.sendMessage(
          jid,
          {
            text:
              `GROUP WARNINGS\n\n` +
              (
                lines.length
                  ? lines.join("\n")
                  : "No active warnings in this group."
              ),
            mentions: entries.map(([user]) => user)
          },
          { quoted: msg }
        );
      }

      // Commands requiring a target
      const target = getTarget(msg, ctx);

      if (!target) {
        return sock.sendMessage(
          jid,
          {
            text: "Please mention a group member or reply to their message."
          },
          { quoted: msg }
        );
      }

      const targetId = normalizeId(target);

      const participant = (meta.participants || []).find(
        p => normalizeId(p.id) === targetId
      );

      if (!participant) {
        return sock.sendMessage(
          jid,
          {
            text: "This member is not in the group."
          },
          { quoted: msg }
        );
      }

      const ownerId = normalizeId(meta.owner || "");

      const botIds = [
        sock?.user?.id,
        sock?.user?.lid
      ].map(normalizeId);

      if (
        targetId === ownerId ||
        botIds.includes(targetId)
      ) {
        return sock.sendMessage(
          jid,
          {
            text: "This action cannot be performed on the group owner or bot."
          },
          { quoted: msg }
        );
      }

      // Add / remove warnings
      if (cmd === "warn" || cmd === "unwarn") {
        store.warns[jid] ||= {};

        const current = Number(
          store.warns[jid][target] || 0
        );

        store.warns[jid][target] = cmd === "warn"
          ? current + 1
          : Math.max(0, current - 1);

        await saveStore(store);

        return sock.sendMessage(
          jid,
          {
            text: cmd === "warn"
              ? `@${target.split("@")[0]} received a warning. Total warnings: ${store.warns[jid][target]}`
              : `Warning count reduced for @${target.split("@")[0]}. Current warnings: ${store.warns[jid][target]}`,
            mentions: [target]
          },
          { quoted: msg }
        );
      }

      // Unban information
      if (cmd === "unban") {
        return sock.sendMessage(
          jid,
          {
            text: "WhatsApp does not provide a direct unban action here. Invite the member again using the group invite link."
          },
          { quoted: msg }
        );
      }

      if (!["ban", "promote", "demote"].includes(cmd)) {
        return sock.sendMessage(
          jid,
          {
            text: "Unknown or unsupported group command."
          },
          { quoted: msg }
        );
      }

      if (!(await requireBotAdmin(sock, jid, msg))) return;

      if (cmd === "promote" && isAdmin(participant)) {
        return sock.sendMessage(
          jid,
          {
            text: "This member is already an admin."
          },
          { quoted: msg }
        );
      }

      if (cmd === "ban" && isAdmin(participant)) {
        return sock.sendMessage(
          jid,
          {
            text: "Admin members cannot be removed with this command."
          },
          { quoted: msg }
        );
      }

      if (cmd === "demote" && !isAdmin(participant)) {
        return sock.sendMessage(
          jid,
          {
            text: "This member is not an admin."
          },
          { quoted: msg }
        );
      }

      if (cmd === "demote" && targetId === ownerId) {
        return sock.sendMessage(
          jid,
          {
            text: "The group owner cannot be demoted."
          },
          { quoted: msg }
        );
      }

      const action =
        cmd === "promote"
          ? "promote"
          : cmd === "demote"
            ? "demote"
            : "remove";

      await sock.groupParticipantsUpdate(
        jid,
        [target],
        action
      );

      return sock.sendMessage(
        jid,
        {
          text: cmd === "promote"
            ? `@${target.split("@")[0]} has been promoted to admin.`
            : cmd === "demote"
              ? `@${target.split("@")[0]} has been demoted.`
              : `@${target.split("@")[0]} has been removed from the group.`,
          mentions: [target]
        },
        { quoted: msg }
      );

    } catch (error) {
      console.error("[GROUP SUITE ERROR]", error);

      await sock.sendMessage(
        jid,
        {
          text:
            `Command failed.\n` +
            `Error: ${String(error?.message || error).slice(0, 400)}\n\n` +
            "Please check the bot logs if the problem continues."
        },
        { quoted: msg }
      ).catch(() => {});
    }
  }
};
