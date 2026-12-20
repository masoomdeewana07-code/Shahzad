module.exports = {
  name: "react",
  aliases: ["autoreact", "rx"],
  category: "owner",
  ownerOnly: true,
  description: "Toggle auto-reaction on/off or change reaction emoji",

  async execute(sock, msg, ctx) {
    const { jid, args, getReactSettings, setReactSettings } = ctx;
    const sub = (args[0] || "").toLowerCase();
    const current = getReactSettings();

    if (!sub) {
      await sock.sendMessage(
        jid,
        {
          text:
            `*Auto React Status*\n` +
            `State: *${current.enabled ? "ON" : "OFF"}*\n` +
            `Emoji: ${current.emoji}\n\n` +
            `استعمال:\n` +
            `• \`.react on\`\n` +
            `• \`.react off\`\n` +
            `• \`.react 🔥\``
        },
        { quoted: msg }
      );
      return;
    }

    if (sub === "on" || sub === "enable") {
      const updated = setReactSettings({ enabled: true });
      await sock.sendMessage(
        jid,
        { text: `Auto-react *ON* ہو گیا (${updated.emoji}).` },
        { quoted: msg }
      );
      return;
    }

    if (sub === "off" || sub === "disable") {
      const updated = setReactSettings({ enabled: false });
      await sock.sendMessage(
        jid,
        { text: `Auto-react *OFF* ہو گیا (${updated.emoji}).` },
        { quoted: msg }
      );
      return;
    }

    const updated = setReactSettings({ emoji: args[0], enabled: true });
    await sock.sendMessage(
      jid,
      { text: `Reaction emoji بدل کر ${updated.emoji} کر دیا گیا ہے۔` },
      { quoted: msg }
    );
  }
};
