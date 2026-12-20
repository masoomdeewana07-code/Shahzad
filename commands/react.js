module.exports = {
  name: "react",
  aliases: ["autoreact", "rx"],
  category: "owner",
  ownerOnly: true,
  description: "Auto-react on/off, auto/fixed mode, and custom per-command emoji",

  async execute(sock, msg, ctx) {
    const { jid, args, getReactSettings, setReactSettings } = ctx;
    const sub = (args[0] || "").toLowerCase();
    const current = getReactSettings();

    if (!sub) {
      const customCount = Object.keys(current.customMap || {}).length;
      await sock.sendMessage(
        jid,
        {
          text:
            `*Auto React Status*\n` +
            `State: *${current.enabled ? "ON" : "OFF"}*\n` +
            `Mode: *${current.mode.toUpperCase()}*\n` +
            `Default Emoji: ${current.emoji}\n` +
            `Custom Commands: *${customCount}*\n\n` +
            `*استعمال:*\n` +
            `• \`.react on\` / \`.react off\`\n` +
            `• \`.react auto\` (ہر کمانڈ کا الگ ایموجی)\n` +
            `• \`.react fixed 🔥\` (سب کمانڈز پر ایک ایموجی)\n` +
            `• \`.react set sticker 🔥\` (کسی کمانڈ کا ایموجی سیٹ کریں)\n` +
            `• \`.react list\` (کسٹم ایموجیز دیکھیں)`
        },
        { quoted: msg }
      );
      return;
    }

    if (sub === "on" || sub === "enable") {
      const updated = setReactSettings({ enabled: true });
      await sock.sendMessage(
        jid,
        { text: `Auto-react *ON* ہو گیا (Mode: *${updated.mode.toUpperCase()}*).` },
        { quoted: msg }
      );
      return;
    }

    if (sub === "off" || sub === "disable") {
      setReactSettings({ enabled: false });
      await sock.sendMessage(
        jid,
        { text: `Auto-react *OFF* ہو گیا ہے۔` },
        { quoted: msg }
      );
      return;
    }

    if (sub === "auto") {
      setReactSettings({ mode: "auto", enabled: true });
      await sock.sendMessage(
        jid,
        { text: `React mode *AUTO* ہو گیا — اب ہر کمانڈ پر اسی حساب سے ایموجی لگے گا۔` },
        { quoted: msg }
      );
      return;
    }

    if (sub === "fixed") {
      const emoji = args[1] || current.emoji || "⚡";
      setReactSettings({ mode: "fixed", emoji, enabled: true });
      await sock.sendMessage(
        jid,
        { text: `React mode *FIXED* ہو گیا — اب سب کمانڈز پر ${emoji} لگے گا۔` },
        { quoted: msg }
      );
      return;
    }

    if (sub === "set") {
      const targetCmd = (args[1] || "").toLowerCase().replace(/^\./, "");
      const emoji = args[2];
      if (!targetCmd || !emoji) {
        await sock.sendMessage(
          jid,
          { text: `Usage: \`.react set <command> <emoji>\`\nExample: \`.react set sticker 🔥\`` },
          { quoted: msg }
        );
        return;
      }

      const customMap = { ...(current.customMap || {}), [targetCmd]: emoji };
      setReactSettings({ customMap, mode: "auto", enabled: true });
      await sock.sendMessage(
        jid,
        { text: `کمانڈ *.${targetCmd}* کا ری ایکٹ ایموجی ${emoji} سیٹ ہو گیا ہے۔` },
        { quoted: msg }
      );
      return;
    }

    if (sub === "list") {
      const entries = Object.entries(current.customMap || {});
      if (!entries.length) {
        await sock.sendMessage(
          jid,
          { text: `ابھی کوئی کسٹم ایموجی سیٹ نہیں ہے۔ ڈیفالٹ آٹو میپنگ چل رہی ہے۔` },
          { quoted: msg }
        );
        return;
      }
      const lines = entries.map(([k, v]) => `• \`.${k}\` → ${v}`).join("\n");
      await sock.sendMessage(
        jid,
        { text: `*Custom Command Reactions*\n\n${lines}` },
        { quoted: msg }
      );
      return;
    }

    // اگر سیدھا ایموجی لکھا جائے جیسے .react 🔥
    const updated = setReactSettings({ emoji: args[0], mode: "fixed", enabled: true });
    await sock.sendMessage(
      jid,
      { text: `Default reaction emoji بدل کر ${updated.emoji} (FIXED mode) کر دیا گیا ہے۔` },
      { quoted: msg }
    );
  }
};
