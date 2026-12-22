const {
  loadStore,
  saveStore
} = require("../lib/groupGuard");

function normalizeId(value = "") {
  return String(value || "")
    .split(":")[0]
    .split("@")[0]
    .replace(/\D/g, "");
}

async function getGroupPermissions(sock, jid, sender) {
  const metadata = await sock.groupMetadata(jid);

  const senderId = normalizeId(sender);

  const botIds = [
    sock?.user?.id,
    sock?.user?.lid
  ].map(normalizeId).filter(Boolean);

  const senderAdmin =
    normalizeId(metadata?.owner || metadata?.subjectOwner || "") === senderId ||
    (metadata?.participants || []).some(participant =>
      normalizeId(participant.id) === senderId &&
      (
        participant.admin === "admin" ||
        participant.admin === "superadmin"
      )
    );

  const botAdmin = (metadata?.participants || []).some(participant =>
    botIds.includes(normalizeId(participant.id)) &&
    (
      participant.admin === "admin" ||
      participant.admin === "superadmin"
    )
  );

  return {
    senderAdmin,
    botAdmin
  };
}

module.exports = {
  name: "link",
  aliases: [],
  category: "group",
  groupOnly: true,
  description: "Enable or disable group anti-link protection",

  async execute(sock, msg, ctx = {}) {
    const jid = ctx.jid || msg?.key?.remoteJid;

    if (!jid || !jid.endsWith("@g.us")) {
      return;
    }

    const sender =
      ctx.senderJid ||
      msg?.key?.participant ||
      "";

    let permissions;

    try {
      permissions = await getGroupPermissions(
        sock,
        jid,
        sender
      );
    } catch (error) {
      await sock.sendMessage(
        jid,
        {
          text: `گروپ ایڈمن کی تصدیق نہیں ہو سکی: ${error?.message || error}`
        },
        { quoted: msg }
      );

      return;
    }

    if (!permissions?.senderAdmin) {
      await sock.sendMessage(
        jid,
        {
          text: "⛔ Anti-link سیٹنگ صرف گروپ ایڈمن تبدیل کر سکتا ہے۔"
        },
        { quoted: msg }
      );

      return;
    }

    const action = String(
      ctx.argsText || ""
    ).trim().toLowerCase();

    if (!["on", "off"].includes(action)) {
      const enabled = Boolean(
        loadStore().antilink?.[jid]
      );

      await sock.sendMessage(
        jid,
        {
          text:
            `Anti-link اس وقت ${enabled ? "ON" : "OFF"} ہے۔\n` +
            "استعمال: .link on / .link off"
        },
        { quoted: msg }
      );

      return;
    }

    if (action === "on" && !permissions?.botAdmin) {
      await sock.sendMessage(
        jid,
        {
          text: "⛔ Anti-link آن کرنے سے پہلے SHAHZAD MD کو گروپ Admin بنائیں۔"
        },
        { quoted: msg }
      );

      return;
    }

    const store = loadStore();

    store.antilink[jid] = action === "on";

    saveStore(store);

    await sock.sendMessage(
      jid,
      {
        text: action === "on"
          ? "✅ Anti-link آن ہو گیا۔"
          : "🛑 Anti-link آف ہو گیا۔"
      },
      { quoted: msg }
    );
  }
};
