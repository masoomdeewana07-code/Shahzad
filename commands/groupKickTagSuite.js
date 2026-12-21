function extractTargetJid(msg) {
  const ctx =
    msg?.message?.extendedTextMessage?.contextInfo ||
    msg?.message?.imageMessage?.contextInfo ||
    msg?.message?.videoMessage?.contextInfo ||
    {};

  if (Array.isArray(ctx.mentionedJid) && ctx.mentionedJid[0]) {
    return ctx.mentionedJid[0];
  }
  if (ctx.participant) {
    return ctx.participant;
  }
  return null;
}

function normalizeUserId(jid = "") {
  return String(jid).split(":")[0].split("@")[0];
}

function sameUser(a = "", b = "") {
  return normalizeUserId(a) && normalizeUserId(a) === normalizeUserId(b);
}

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

async function getGroupInfo(sock, jid) {
  const meta = await sock.groupMetadata(jid);
  const participants = Array.isArray(meta?.participants) ? meta.participants : [];
  const botId = sock?.user?.id || sock?.user?.lid || "";
  const ownerId = meta?.owner || meta?.subjectOwner || "";

  const adminIds = new Set(
    participants
      .filter((p) => p.admin === "admin" || p.admin === "superadmin")
      .map((p) => normalizeUserId(p.id))
  );

  return { meta, participants, botId, ownerId, adminIds };
}

async function removeMembersSafe(sock, jid, jids, delayMs = 900) {
  const removed = [];
  const failed = [];

  for (const target of jids) {
    try {
      await sock.groupParticipantsUpdate(jid, [target], "remove");
      removed.push(target);
    } catch {
      failed.push(target);
    }
    if (delayMs > 0) {
      await sleep(delayMs);
    }
  }

  return { removed, failed };
}

module.exports = {
  name: "k",
  aliases: [
    "kick",
    "remove",
    "rk",
    "kickall",
    "wipegroup",
    "clearmembers",
    "kicknonadmins",
    "kickbots",
    "tagall",
    "tagallnum",
    "taglines",
    "listall",
    "mentionall",
    "admins",
    "tagadmins",
    "kickwarn",
    "ghostkick"
  ],
  category: "group",
  description: "Advanced kick, kickall, and line-by-line tagall commands",

  async execute(sock, msg, ctx = {}) {
    const jid = ctx?.jid || msg?.key?.remoteJid;
    if (!jid || !jid.endsWith("@g.us")) {
      await sock.sendMessage(
        jid,
        { text: "Yeh commands sirf WhatsApp group mein kaam karti hain." },
        { quoted: msg }
      );
      return;
    }

    const cmd = String(ctx?.commandName || ctx?.command || "k").toLowerCase();
    const argsText = String(ctx?.argsText || "").trim();
    const { meta, participants, botId, ownerId, adminIds } = await getGroupInfo(sock, jid);

    // 1. TAG ALL (har number line by line)
    if (["tagall", "tagallnum", "taglines", "listall", "mentionall"].includes(cmd)) {
      const mentions = participants.map((p) => p.id);
      const lines = mentions.map((u, idx) => `${idx + 1}. @${normalizeUserId(u)}`);
      const header =
        `📢 *TAG ALL — ${meta.subject || "Group"}*\n` +
        `👥 *Total:* ${mentions.length}\n` +
        (argsText ? `💬 *Note:* ${argsText}\n` : "") +
        `\n`;

      await sock.sendMessage(
        jid,
        { text: `${header}${lines.join("\n")}`, mentions },
        { quoted: msg }
      );
      return;
    }

    // 2. TAG ADMINS (line by line)
    if (["admins", "tagadmins"].includes(cmd)) {
      const admins = participants
        .filter((p) => p.admin === "admin" || p.admin === "superadmin")
        .map((p) => p.id);

      const lines = admins.map((u, idx) => `${idx + 1}. @${normalizeUserId(u)}`);
      await sock.sendMessage(
        jid,
        {
          text: `🛡️ *GROUP ADMINS (${admins.length})*\n\n${lines.join("\n")}`,
          mentions: admins
        },
        { quoted: msg }
      );
      return;
    }

    // 3. KICK ALL (bot aur group owner ko chhor kar baqi sab)
    if (["kickall", "wipegroup", "clearmembers"].includes(cmd)) {
      const targets = participants
        .map((p) => p.id)
        .filter((u) => !sameUser(u, botId) && !sameUser(u, ownerId));

      if (!targets.length) {
        await sock.sendMessage(jid, { text: "Remove karne ke liye koi member nahi mila." }, { quoted: msg });
        return;
      }

      await sock.sendMessage(
        jid,
        { text: `⚠️ *KICK ALL STARTED* — ${targets.length} members remove ho rahe hain...` },
        { quoted: msg }
      );

      const { removed, failed } = await removeMembersSafe(sock, jid, targets, 1000);
      await sock.sendMessage(
        jid,
        {
          text:
            `✅ *KICK ALL COMPLETE*\n` +
            `• Removed: ${removed.length}\n` +
            `• Failed: ${failed.length}`
        },
        { quoted: msg }
      );
      return;
    }

    // 4. KICK NON-ADMINS
    if (cmd === "kicknonadmins") {
      const targets = participants
        .filter((p) => !p.admin)
        .map((p) => p.id)
        .filter((u) => !sameUser(u, botId) && !sameUser(u, ownerId));

      const { removed, failed } = await removeMembersSafe(sock, jid, targets, 900);
      await sock.sendMessage(
        jid,
        { text: `🧹 Non-admins removed: ${removed.length} | Failed: ${failed.length}` },
        { quoted: msg }
      );
      return;
    }

    // 5. KICK BOTS / LID DUPLICATES (optional cleanup)
    if (cmd === "kickbots") {
      const targets = participants
        .map((p) => p.id)
        .filter((u) => !sameUser(u, botId) && !sameUser(u, ownerId) && String(u).includes("bot"));

      const { removed } = await removeMembersSafe(sock, jid, targets, 800);
      await sock.sendMessage(jid, { text: `🤖 Bots removed: ${removed.length}` }, { quoted: msg });
      return;
    }

    // 6. SINGLE KICK (.k, .kick, .remove, .rk, .kickwarn, .ghostkick)
    const target = extractTargetJid(msg);
    if (!target) {
      await sock.sendMessage(
        jid,
        { text: "Kisi ke message par reply karke `.k` likhein ya `@mention` karein." },
        { quoted: msg }
      );
      return;
    }

    if (sameUser(target, botId)) {
      await sock.sendMessage(jid, { text: "Main khud ko kick nahi kar sakta." }, { quoted: msg });
      return;
    }

    const sender = msg?.key?.participant || "";
    if (cmd === "kickwarn") {
      await sock.sendMessage(
        jid,
        {
          text: `⚠️ @${normalizeUserId(target)} ko final warning ke baad kick kiya ja raha hai.`,
          mentions: [target]
        },
        { quoted: msg }
      );
      await sleep(700);
    }

    try {
      await sock.groupParticipantsUpdate(jid, [target], "remove");
      if (cmd !== "ghostkick") {
        await sock.sendMessage(
          jid,
          {
            text: `👢 @${normalizeUserId(target)} ko group se nikal diya gaya${sender ? ` (by @${normalizeUserId(sender)})` : ""}.`,
            mentions: sender ? [target, sender] : [target]
          },
          { quoted: msg }
        );
      }
    } catch (err) {
      await sock.sendMessage(
        jid,
        { text: `❌ Kick nahi ho saka: ${err?.message || "Bot ko admin check karein"}` },
        { quoted: msg }
      );
    }
  }
};
