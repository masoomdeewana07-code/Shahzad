const { loadStore, saveStore } = require("../lib/groupGuard");

function getTarget(msg) {
  const ctx = msg?.message?.extendedTextMessage?.contextInfo;
  if (ctx?.mentionedJid?.[0]) return ctx.mentionedJid[0];
  if (ctx?.participant) return ctx.participant;
  return null;
}

module.exports = {
  name: "antilink",
  aliases: ["warn", "unwarn", "warns", "kick", "ban", "unban", "promote", "demote", "open", "close", "glink", "revoke", "tagall", "hidetag", "report", "bigbroadcast"],
  category: "group",
  description: "Full WhatsApp group moderation and anti-link suite",

  async execute(sock, msg, ctx = {}) {
    const jid = ctx?.jid || msg?.key?.remoteJid;
    if (!jid) return;

    const cmd = String(ctx?.commandName || "").toLowerCase();
    const argsText = String(ctx?.argsText || "").trim();
    const isGroup = jid.endsWith("@g.us");
    const store = loadStore();

    if (cmd === "bigbroadcast") {
      if (!argsText) {
        await sock.sendMessage(jid, { text: "مثال: `.bigbroadcast اہم اعلان`" }, { quoted: msg });
        return;
      }
      const groups = Object.keys(await sock.groupFetchAllParticipating().catch(() => ({})));
      let sent = 0;
      for (const gid of groups) {
        try {
          await sock.sendMessage(gid, { text: `📢 *BROADCAST*\n\n${argsText}` });
          sent++;
        } catch {}
      }
      await sock.sendMessage(jid, { text: `✅ ${sent} گروپس میں براڈکاسٹ بھیج دیا گیا۔` }, { quoted: msg });
      return;
    }

    if (!isGroup) {
      await sock.sendMessage(jid, { text: "یہ کمانڈ صرف گروپ میں کام کرتی ہے۔" }, { quoted: msg });
      return;
    }

    if (cmd === "antilink") {
      const mode = argsText.toLowerCase();
      if (mode === "on") {
        store.antilink[jid] = true;
        saveStore(store);
        await sock.sendMessage(jid, { text: "✅ Anti-Link آن ہو گیا (1st وارننگ، 2nd ڈیلیٹ + کِک)۔" }, { quoted: msg });
      } else if (mode === "off") {
        store.antilink[jid] = false;
        saveStore(store);
        await sock.sendMessage(jid, { text: "🛑 Anti-Link آف ہو گیا۔" }, { quoted: msg });
      } else {
        const status = store.antilink[jid] ? "ON" : "OFF";
        await sock.sendMessage(jid, { text: `Anti-Link اس وقت *${status}* ہے۔ استعمال: \`.antilink on/off\`` }, { quoted: msg });
      }
      return;
    }

    if (cmd === "open") {
      await sock.groupSettingUpdate(jid, "not_announcement");
      await sock.sendMessage(jid, { text: "🔓 گروپ اوپن کر دیا گیا۔" }, { quoted: msg });
      return;
    }

    if (cmd === "close") {
      await sock.groupSettingUpdate(jid, "announcement");
      await sock.sendMessage(jid, { text: "🔒 گروپ کلوز کر دیا گیا۔" }, { quoted: msg });
      return;
    }

    if (cmd === "glink") {
      const code = await sock.groupInviteCode(jid);
      await sock.sendMessage(jid, { text: `🔗 https://chat.whatsapp.com/${code}` }, { quoted: msg });
      return;
    }

    if (cmd === "revoke") {
      const code = await sock.groupRevokeInvite(jid);
      await sock.sendMessage(jid, { text: `♻️ نیا لنک: https://chat.whatsapp.com/${code}` }, { quoted: msg });
      return;
    }

    if (cmd === "tagall" || cmd === "hidetag") {
      const meta = await sock.groupMetadata(jid);
      const mentions = meta.participants.map((p) => p.id);
      if (cmd === "hidetag") {
        await sock.sendMessage(jid, { text: argsText || "📢", mentions }, { quoted: msg });
      } else {
        const list = mentions.map((u, i) => `${i + 1}. @${u.split("@")[0]}`).join("\n");
        await sock.sendMessage(jid, { text: `${argsText ? argsText + "\n\n" : ""}${list}`, mentions }, { quoted: msg });
      }
      return;
    }

    if (cmd === "report") {
      const meta = await sock.groupMetadata(jid);
      const admins = meta.participants.filter((p) => p.admin).map((p) => p.id);
      await sock.sendMessage(
        jid,
        { text: `🚨 *REPORT*\n${argsText || "ایڈمن توجہ دیں"}\n\nAdmins: ${admins.map((a) => "@" + a.split("@")[0]).join(" ")}`, mentions: admins },
        { quoted: msg }
      );
      return;
    }

    const target = getTarget(msg);
    if (!target) {
      await sock.sendMessage(jid, { text: "کسی ممبر کو مینشن کریں یا اس کے میسج کا ریپلائی دیں۔" }, { quoted: msg });
      return;
    }

    store.warns[jid] = store.warns[jid] || {};
    store.banned = store.banned || {};
    store.banned[jid] = store.banned[jid] || [];

    if (cmd === "warn") {
      const count = (store.warns[jid][target] || 0) + 1;
      store.warns[jid][target] = count;
      saveStore(store);
      if (count >= 2) {
        store.warns[jid][target] = 0;
        saveStore(store);
        await sock.groupParticipantsUpdate(jid, [target], "remove");
        await sock.sendMessage(jid, { text: `🚫 @${target.split("@")[0]} 2 وارننگز پر ریموو کر دیا گیا۔`, mentions: [target] }, { quoted: msg });
      } else {
        await sock.sendMessage(jid, { text: `⚠️ @${target.split("@")[0]} وارننگ (${count}/2)۔`, mentions: [target] }, { quoted: msg });
      }
    } else if (cmd === "unwarn") {
      store.warns[jid][target] = 0;
      saveStore(store);
      await sock.sendMessage(jid, { text: `✅ @${target.split("@")[0]} کی وارننگز صاف ہو گئیں۔`, mentions: [target] }, { quoted: msg });
    } else if (cmd === "kick") {
      await sock.groupParticipantsUpdate(jid, [target], "remove");
      await sock.sendMessage(jid, { text: `👢 @${target.split("@")[0]} کو نکال دیا گیا۔`, mentions: [target] }, { quoted: msg });
    } else if (cmd === "ban") {
      if (!store.banned[jid].includes(target)) store.banned[jid].push(target);
      saveStore(store);
      await sock.groupParticipantsUpdate(jid, [target], "remove").catch(() => {});
      await sock.sendMessage(jid, { text: `⛔ @${target.split("@")[0]} بین ہو گیا۔`, mentions: [target] }, { quoted: msg });
    } else if (cmd === "unban") {
      store.banned[jid] = store.banned[jid].filter((u) => u !== target);
      saveStore(store);
      await sock.sendMessage(jid, { text: `✅ @${target.split("@")[0]} ان بین ہو گیا۔`, mentions: [target] }, { quoted: msg });
    } else if (cmd === "promote") {
      await sock.groupParticipantsUpdate(jid, [target], "promote");
      await sock.sendMessage(jid, { text: `⬆️ @${target.split("@")[0]} ایڈمن بن گیا۔`, mentions: [target] }, { quoted: msg });
    } else if (cmd === "demote") {
      await sock.groupParticipantsUpdate(jid, [target], "demote");
      await sock.sendMessage(jid, { text: `⬇️ @${target.split("@")[0]} سے ایڈمن ہٹا دیا گیا۔`, mentions: [target] }, { quoted: msg });
    }
  }
};
