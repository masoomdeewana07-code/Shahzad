const { loadStore, saveStore } = require("../lib/groupGuard");

function normalizeId(jid = "") {
  return String(jid || "")
    .split(":")[0]
    .split("@")[0]
    .replace(/\D/g, "");
}

async function botIsGroupAdmin(sock, jid, meta = null) {
  const group = meta || await sock.groupMetadata(jid);
  const botIds = [sock?.user?.id, sock?.user?.lid]
    .map(normalizeId)
    .filter(Boolean);

  return (group?.participants || []).some((p) =>
    botIds.includes(normalizeId(p.id)) &&
    (p.admin === "admin" || p.admin === "superadmin")
  );
}

async function requireBotAdmin(sock, jid, msg) {
  try {
    if (await botIsGroupAdmin(sock, jid)) return true;
  } catch (_) {}

  await sock.sendMessage(jid, {
    text: "⛔ یہ کارروائی نہیں ہوئی۔ پہلے SHAHZAD MD کو اس گروپ میں Admin بنائیں۔"
  }, { quoted: msg });

  return false;
}

function getTarget(msg) {
  const ctx = msg?.message?.extendedTextMessage?.contextInfo;

  if (ctx?.mentionedJid?.[0]) return ctx.mentionedJid[0];
  if (ctx?.participant) return ctx.participant;

  return null;
}

module.exports = {
  name: "antilink",
  aliases: [
    "link", "warn", "unwarn", "warns", "ban", "unban",
    "promote", "demote", "open", "close", "glink",
    "revoke", "hidetag", "report", "bigbroadcast"
  ],
  ownerOnly: false,
  category: "group",
  description: "WhatsApp group moderation and anti-link suite",

  async execute(sock, msg, ctx = {}) {
    const jid = ctx?.jid || msg?.key?.remoteJid;
    if (!jid) return;

    const cmd = String(ctx?.commandName || "").toLowerCase();
    const argsText = String(ctx?.argsText || "").trim();
    const isGroup = jid.endsWith("@g.us");
    const store = loadStore();

    if (cmd === "bigbroadcast") {
      if (!ctx.isOwner) {
        await sock.sendMessage(jid, {
          text: "⛔ یہ کمانڈ صرف بوٹ اونر چلا سکتا ہے۔"
        }, { quoted: msg });
        return;
      }

      if (!argsText) {
        await sock.sendMessage(jid, {
          text: "مثال: `.bigbroadcast اہم اعلان`"
        }, { quoted: msg });
        return;
      }

      const groups = Object.keys(
        await sock.groupFetchAllParticipating().catch(() => ({}))
      );

      let sent = 0;

      for (const gid of groups) {
        try {
          await sock.sendMessage(gid, {
            text: `📢 *BROADCAST*\n\n${argsText}`
          });
          sent++;
        } catch {}
      }

      await sock.sendMessage(jid, {
        text: `✅ ${sent} گروپس میں براڈکاسٹ بھیج دیا گیا۔`
      }, { quoted: msg });

      return;
    }

    if (!isGroup) {
      await sock.sendMessage(jid, {
        text: "یہ کمانڈ صرف گروپ میں کام کرتی ہے۔"
      }, { quoted: msg });
      return;
    }

    if (cmd !== "antilink" && cmd !== "link") {
      let senderIsAdmin = false;

      try {
        const meta = await sock.groupMetadata(jid);
        const sender = normalizeId(ctx.senderJid || msg?.key?.participant || "");

        senderIsAdmin =
          normalizeId(meta?.owner || "") === sender ||
          (meta?.participants || []).some(p =>
            normalizeId(p.id) === sender &&
            (p.admin === "admin" || p.admin === "superadmin")
          );
      } catch (_) {}

      if (!senderIsAdmin) {
        await sock.sendMessage(jid, {
          text: "⛔ یہ گروپ کمانڈ صرف ایڈمن چلا سکتا ہے۔"
        }, { quoted: msg });
        return;
      }
    }

    if (cmd === "antilink" || cmd === "link") {
      let senderIsAdmin = false;

      try {
        const meta = await sock.groupMetadata(jid);
        const sender = normalizeId(ctx.senderJid || msg?.key?.participant || "");

        senderIsAdmin =
          normalizeId(meta?.owner || "") === sender ||
          (meta?.participants || []).some(p =>
            normalizeId(p.id) === sender &&
            (p.admin === "admin" || p.admin === "superadmin")
          );
      } catch (_) {}

      if (!senderIsAdmin) {
        await sock.sendMessage(jid, {
          text: "⛔ Anti-link سیٹنگ صرف گروپ ایڈمن بدل سکتا ہے۔"
        }, { quoted: msg });
        return;
      }

      const mode = argsText.toLowerCase();

      if (mode === "on") {
        store.antilink[jid] = true;
        saveStore(store);
        await sock.sendMessage(jid, {
          text: "✅ Anti-Link آن ہو گیا (1st وارننگ، 2nd ڈیلیٹ + کِک)۔"
        }, { quoted: msg });
      } else if (mode === "off") {
        store.antilink[jid] = false;
        saveStore(store);
        await sock.sendMessage(jid, {
          text: "🛑 Anti-Link آف ہو گیا۔"
        }, { quoted: msg });
      } else {
        const status = store.antilink[jid] ? "ON" : "OFF";
        await sock.sendMessage(jid, {
          text: `Anti-Link اس وقت *${status}* ہے۔ استعمال: \`.antilink on/off\``
        }, { quoted: msg });
      }

      return;
    }

    if (["open", "close", "revoke", "warn", "kick", "ban", "unban", "promote", "demote"].includes(cmd)) {
      if (!(await requireBotAdmin(sock, jid, msg))) return;
    }

    if (cmd === "open") {
      await sock.groupSettingUpdate(jid, "not_announcement");
      await sock.sendMessage(jid, {
        text: "🔓 گروپ اوپن کر دیا گیا۔"
      }, { quoted: msg });
      return;
    }

    if (cmd === "close") {
      await sock.groupSettingUpdate(jid, "announcement");
      await sock.sendMessage(jid, {
        text: "🔒 گروپ کلوز کر دیا گیا۔"
      }, { quoted: msg });
      return;
    }

    if (cmd === "glink") {
      const code = await sock.groupInviteCode(jid);
      await sock.sendMessage(jid, {
        text: `🔗 https://chat.whatsapp.com/${code}`
      }, { quoted: msg });
      return;
    }

    if (cmd === "revoke") {
      const code = await sock.groupRevokeInvite(jid);
      await sock.sendMessage(jid, {
        text: `♻️ نیا لنک: https://chat.whatsapp.com/${code}`
      }, { quoted: msg });
      return;
    }

    if (cmd === "tagall" || cmd === "hidetag") {
      const meta = await sock.groupMetadata(jid);
      const mentions = meta.participants.map((p) => p.id);

      if (cmd === "hidetag") {
        await sock.sendMessage(jid, {
          text: argsText || "📢",
          mentions
        }, { quoted: msg });
      } else {
        const list = mentions
          .map((u, i) => `${i + 1}. @${u.split("@")[0]}`)
          .join("\n");

        await sock.sendMessage(jid, {
          text: `${argsText ? argsText + "\n\n" : ""}${list}`,
          mentions
        }, { quoted: msg });
      }

      return;
    }

    if (cmd === "report") {
      const meta = await sock.groupMetadata(jid);
      const admins = meta.participants
        .filter((p) => p.admin)
        .map((p) => p.id);

      await sock.sendMessage(jid, {
        text: `🚨 *REPORT*\n${argsText || "ایڈمن توجہ دیں"}\n\nAdmins: ${admins.map((a) => "@" + a.split("@")[0]).join(" ")}`,
        mentions: admins
      }, { quoted: msg });

      return;
    }

    if (cmd === "warns") {
      const entries = Object.entries(store.warns[jid] || {})
        .filter(([, count]) => Number(count) > 0);

      const text = entries.length
        ? entries.map(([user, count], index) =>
            `${index + 1}. @${user.split("@")[0]} — ${count}`
          ).join("\n")
        : "اس گروپ میں کوئی فعال وارننگ نہیں۔";

      const mentions = entries.map(([user]) => user);

      await sock.sendMessage(jid, {
        text: `⚠️ *GROUP WARNINGS*\n\n${text}`,
        mentions
      }, { quoted: msg });

      return;
    }

    const target = getTarget(msg);

    if (!target) {
      await sock.sendMessage(jid, {
        text: "کسی ممبر کو مینشن کریں یا اس کے میسج کا ریپلائی دیں۔"
      }, { quoted: msg });
      return;
    }

    const targetId = normalizeId(target);
    const meta = await sock.groupMetadata(jid);
    const targetIsAdmin = (meta.participants || []).some(p =>
      normalizeId(p.id) === targetId &&
      (p.admin === "admin" || p.admin === "superadmin")
    );

    if (targetIsAdmin) {
      await sock.sendMessage(jid, {
        text: "⛔ ایڈمن ممبر پر یہ کارروائی نہیں کی جا سکتی۔"
      }, { quoted: msg });
      return;
    }

    if (cmd === "kick" || cmd === "ban") {
      await sock.groupParticipantsUpdate(jid, [target], "remove");
      await sock.sendMessage(jid, {
        text: `✅ @${target.split("@")[0]} کو گروپ سے ہٹا دیا گیا۔`,
        mentions: [target]
      }, { quoted: msg });
      return;
    }

    if (cmd === "promote") {
      await sock.groupParticipantsUpdate(jid, [target], "promote");
      await sock.sendMessage(jid, {
        text: `✅ @${target.split("@")[0]} کو ایڈمن بنا دیا گیا۔`,
        mentions: [target]
      }, { quoted: msg });
      return;
    }

    if (cmd === "demote") {
      await sock.groupParticipantsUpdate(jid, [target], "demote");
      await sock.sendMessage(jid, {
        text: `✅ @${target.split("@")[0]} کو ایڈمن سے ہٹا دیا گیا۔`,
        mentions: [target]
      }, { quoted: msg });
      return;
    }

    if (cmd === "warn") {
      store.warns[jid] ||= {};
      store.warns[jid][target] = Number(store.warns[jid][target] || 0) + 1;
      saveStore(store);

      await sock.sendMessage(jid, {
        text: `⚠️ @${target.split("@")[0]} کو وارننگ ${store.warns[jid][target]} دی گئی۔`,
        mentions: [target]
      }, { quoted: msg });
      return;
    }

    if (cmd === "unwarn") {
      store.warns[jid] ||= {};
      store.warns[jid][target] = Math.max(
        0,
        Number(store.warns[jid][target] || 0) - 1
      );
      saveStore(store);

      await sock.sendMessage(jid, {
        text: `✅ @${target.split("@")[0]} کی وارننگ کم کر دی گئی۔`,
        mentions: [target]
      }, { quoted: msg });
      return;
    }

    if (cmd === "unban") {
      await sock.sendMessage(jid, {
        text: "یہ کمانڈ صرف اسی ممبر کو دوبارہ شامل کرنے کے لیے ہے جس کا دعوتی لنک آپ کے پاس ہو۔"
      }, { quoted: msg });
      return;
    }
  }
};
