const {
  ensureControlStore,
  setCommandMode,
  toggleCommand,
  setMenuDesign,
  addSongEntry,
  saveControlStore,
  hotReloadCommands
} = require("../../lib/botControl");

module.exports = {
  name: "ctrl",
  aliases: ["panel", "control"],
  category: "owner",
  ownerOnly: true,
  description: "Live WhatsApp control panel for bot modes, menu, songs, and reload",

  async execute(sock, msg, ctx = {}) {
    const jid = ctx?.jid || msg?.key?.remoteJid;
    if (!jid) return;

    const rawArgs = (ctx?.args || []).join(" ").trim();
    const parts = rawArgs ? rawArgs.split(/\s+/) : [];
    const action = (parts[0] || "status").toLowerCase();

    try {
      if (action === "mode" && parts[1]) {
        const m = parts[1].toLowerCase();
        if (!["public", "private"].includes(m)) {
          return sock.sendMessage(jid, { text: "استعمال: `.ctrl mode public|private`" }, { quoted: msg });
        }
        const store = ensureControlStore();
        store.mode = m;
        saveControlStore(store);
        return sock.sendMessage(jid, { text: `✅ بوٹ موڈ سیٹ ہو گیا: *${m.toUpperCase()}*` }, { quoted: msg });
      }

      if (action === "cmd" && parts[1] && parts[2]) {
        const modes = setCommandMode(parts[1], parts[2]);
        return sock.sendMessage(
          jid,
          { text: `✅ *${parts[1]}* → *${modes[parts[1].toLowerCase()] || "default"}*` },
          { quoted: msg }
        );
      }

      if (action === "off" && parts[1]) {
        toggleCommand(parts[1], false);
        return sock.sendMessage(jid, { text: `⛔ *${parts[1]}* بند کر دی گئی۔` }, { quoted: msg });
      }

      if (action === "on" && parts[1]) {
        toggleCommand(parts[1], true);
        return sock.sendMessage(jid, { text: `✅ *${parts[1]}* آن کر دی گئی۔` }, { quoted: msg });
      }

      if (action === "song" && parts[1] && parts[2]) {
        addSongEntry(parts[1], parts.slice(2).join(" "));
        return sock.sendMessage(jid, { text: `🎵 سونگ محفوظ ہو گیا: *${parts[1]}*` }, { quoted: msg });
      }

      if (action === "menuheader") {
        const text = rawArgs.replace(/^menuheader\s+/i, "");
        setMenuDesign({ header: text });
        return sock.sendMessage(jid, { text: "✅ مینو ہیڈر اپڈیٹ ہو گیا۔" }, { quoted: msg });
      }

      if (action === "reload") {
        const registry = ctx?.registry || ctx?.commands;
        const map = registry?.commands instanceof Map ? registry.commands : registry;
        const count = hotReloadCommands(map);
        return sock.sendMessage(jid, { text: `♻️ Reloaded *${count}* command files.` }, { quoted: msg });
      }

      const store = ensureControlStore();
      const summary = [
        "🎛️ *SHAHZAD MD Control Panel*",
        `• Mode: *${store.mode}*`,
        `• Disabled: ${store.disabledCommands.join(", ") || "none"}`,
        `• Per-Cmd Modes: ${JSON.stringify(store.commandModes)}`,
        `• Songs: ${Object.keys(store.songs).length}`,
        "",
        "`.ctrl mode public|private`",
        "`.ctrl cmd <name> public|private|default`",
        "`.ctrl off|on <name>`",
        "`.ctrl song <key> <url>`",
        "`.ctrl menuheader <text>`",
        "`.ctrl reload`"
      ].join("\n");

      await sock.sendMessage(jid, { text: summary }, { quoted: msg });
    } catch (err) {
      await sock.sendMessage(jid, { text: `⚠️ ${err.message}` }, { quoted: msg });
    }
  }
};
