
const DEFAULT_EMOJI = "⚡";

const EMOJI_COLLECTION = [
  "😀 😃 😄 😁 😆 😅 😂 🤣 😊 😇 🙂 🙃 😉 😍 🥰 😘 😋 😎 🤩 🥳",
  "🤔 🫡 🤨 🧐 😐 😑 😶 🙄 😏 😒 😴 🤤 😪 😮 😯 😲 🥺 😢 😭 😤 😡 🤬",
  "👍 👎 👌 🤌 🤏 ✌️ 🤞 🫰 🤟 🤘 🤙 👈 👉 👆 👇 ☝️ ✋ 🤚 🖐️ 🖖 👋",
  "👏 🙌 👐 🤲 🤝 🙏 💪 🦾 🫶 ❤️ 🧡 💛 💚 💙 💜 🖤 🤍 🤎 💔 ❤️‍🔥",
  "🔥 💯 ⭐ 🌟 ✨ ⚡ 💥 💫 💦 💨 🌈 ☀️ 🌙 🌍 🌎 🌏 ☁️ ❄️ ☃️ 🌊",
  "🎉 🎊 🎁 🏆 🥇 🥈 🥉 🎯 🎮 🎲 🎵 🎶 🎤 🎧 🎬 📸 📱 💻 🔔",
  "🚀 ✈️ 🚗 🏎️ 🏍️ 🚲 🚌 🚓 🚑 🚒 🚜 🚂 🚢 ⚓ 🛸",
  "🐶 🐱 🐭 🐹 🐰 🦊 🐻 🐼 🐨 🐯 🦁 🐮 🐷 🐸 🐵 🐔 🐧 🐦 🦋",
  "🍎 🍊 🍋 🍉 🍇 🍓 🥭 🍍 🍌 🍒 🍑 🥑 🍕 🍔 🍟 🌭 🍿 🍩 🍫 ☕",
  "✅ ☑️ ✔️ ❌ ❎ ⚠️ 🚫 ⛔ 🔞 ♻️ 🔰 🆗 🆕 🆒 🆙 🆓 💠 🔷 🔶",
  "👑 💎 💰 💵 💸 🪙 🔑 🔒 🔓 🛡️ ⚔️ 🏹 🎖️ 🏅",
  "💬 🗨️ 💭 🗯️ 📢 📣 📌 📍 📝 📚 📖 📦 📫 📩 📧"
];

function getArgs(ctx) {
  if (Array.isArray(ctx?.args)) return ctx.args;

  const text = String(ctx?.argsText || "").trim();
  return text ? text.split(/\s+/) : [];
}

module.exports = {
  name: "react",
  aliases: ["autoreact", "rx"],
  category: "owner",
  ownerOnly: true,

  description: "Control automatic WhatsApp command reactions",

  async execute(sock, msg, ctx = {}) {
    const jid = ctx?.jid || msg?.key?.remoteJid;
    if (!jid) return;

    const send = async text => {
      return sock.sendMessage(
        jid,
        { text },
        { quoted: msg }
      );
    };

    try {
      if (
        typeof ctx.getReactSettings !== "function" ||
        typeof ctx.setReactSettings !== "function"
      ) {
        return send(
          "❌ React settings are not connected.\n" +
          "Please connect getReactSettings and setReactSettings in the main handler."
        );
      }

      const args = getArgs(ctx);
      const sub = String(args[0] || "").toLowerCase();
      const current = ctx.getReactSettings() || {};

      // STATUS
      if (!sub || sub === "status") {
        const customCount = Object.keys(
          current.customMap || {}
        ).length;

        return send(
          "╭━━〔 ⚡ AUTO REACT 〕━━╮\n\n" +
          `Status: *${current.enabled ? "ON 🟢" : "OFF 🔴"}*\n` +
          `Mode: *${String(current.mode || "auto").toUpperCase()}*\n` +
          `Default Emoji: ${current.emoji || DEFAULT_EMOJI}\n` +
          `Custom Commands: *${customCount}*\n\n` +
          "Commands:\n" +
          "• .react on\n" +
          "• .react off\n" +
          "• .react auto\n" +
          "• .react fixed 🔥\n" +
          "• .react set sticker 😂\n" +
          "• .react remove sticker\n" +
          "• .react list\n" +
          "• .react emojis\n" +
          "• .react status\n\n" +
          "╰━━━━━━━━━━━━━━━━━━━━╯"
        );
      }

      // ON
      if (["on", "enable"].includes(sub)) {
        const updated = ctx.setReactSettings({
          enabled: true
        }) || {};

        return send(
          `✅ Auto React is now *ON*.\nMode: *${String(
            updated.mode || current.mode || "auto"
          ).toUpperCase()}*`
        );
      }

      // OFF
      if (["off", "disable"].includes(sub)) {
        ctx.setReactSettings({
          enabled: false
        });

        return send("🔴 Auto React is now *OFF*.");
      }

      // AUTO MODE
      if (sub === "auto") {
        ctx.setReactSettings({
          mode: "auto",
          enabled: true
        });

        return send(
          "⚡ React mode changed to *AUTO*.\n" +
          "Automatic reactions are ON."
        );
      }

      // FIXED MODE
      if (sub === "fixed") {
        const emoji = args.slice(1).join(" ").trim() ||
          current.emoji ||
          DEFAULT_EMOJI;

        if (emoji.length > 32) {
          return send("❌ Emoji selection is too long.");
        }

        ctx.setReactSettings({
          mode: "fixed",
          emoji,
          enabled: true
        });

        return send(
          `✅ Fixed reaction enabled.\nEmoji: ${emoji}`
        );
      }

      // CUSTOM COMMAND EMOJI
      if (sub === "set") {
        const targetCmd = String(args[1] || "")
          .toLowerCase()
          .replace(/^\./, "")
          .trim();

        const emoji = args.slice(2).join(" ").trim();

        if (!targetCmd || !emoji) {
          return send(
            "Usage:\n.react set sticker 🔥\n.react set play 🎵"
          );
        }

        if (!/^[a-z0-9_-]+$/i.test(targetCmd)) {
          return send("❌ Invalid command name.");
        }

        if (emoji.length > 32) {
          return send("❌ Emoji selection is too long.");
        }

        const customMap = {
          ...(current.customMap || {}),
          [targetCmd]: emoji
        };

        ctx.setReactSettings({
          customMap,
          mode: "auto",
          enabled: true
        });

        return send(
          `✅ Custom reaction saved.\n` +
          `Command: *.${targetCmd}*\n` +
          `Reaction: ${emoji}`
        );
      }

      // REMOVE CUSTOM EMOJI
      if (sub === "remove" || sub === "delete") {
        const targetCmd = String(args[1] || "")
          .toLowerCase()
          .replace(/^\./, "")
          .trim();

        if (!targetCmd) {
          return send("Usage: .react remove sticker");
        }

        const customMap = {
          ...(current.customMap || {})
        };

        if (!Object.prototype.hasOwnProperty.call(
          customMap,
          targetCmd
        )) {
          return send(
            `❌ No custom reaction found for *.${targetCmd}*.`
          );
        }

        delete customMap[targetCmd];

        ctx.setReactSettings({ customMap });

        return send(
          `✅ Custom reaction removed for *.${targetCmd}*.`
        );
      }

      // LIST CUSTOM REACTIONS
      if (sub === "list") {
        const entries = Object.entries(
          current.customMap || {}
        );

        if (!entries.length) {
          return send(
            "No custom reactions saved yet.\n" +
            "Example: .react set sticker 🔥"
          );
        }

        const lines = entries.map(
          ([command, emoji]) => `• .${command} → ${emoji}`
        );

        return send(
          "*CUSTOM COMMAND REACTIONS*\n\n" +
          lines.join("\n")
        );
      }

      // EMOJI COLLECTION
      if (sub === "emojis" || sub === "emoji") {
        return send(
          "╭━━〔 😀 EMOJI COLLECTION 〕━━╮\n\n" +
          EMOJI_COLLECTION.join("\n\n") +
          "\n\n━━━━━━━━━━━━━━━━━━━━\n" +
          "You can also use any emoji from your phone keyboard.\n" +
          "Example: .react fixed 🥰\n" +
          "╰━━━━━━━━━━━━━━━━━━━━╯"
        );
      }

      // DIRECT EMOJI
      if (args.length && sub.length <= 32) {
        const emoji = args.join(" ").trim();

        ctx.setReactSettings({
          emoji,
          mode: "fixed",
          enabled: true
        });

        return send(
          `✅ Default reaction updated.\n` +
          `Emoji: ${emoji}\nMode: FIXED`
        );
      }

      return send(
        "❌ Unknown option.\nType *.react* to see all commands."
      );

    } catch (error) {
      console.error("[REACT COMMAND ERROR]", error);

      return send(
        "❌ React settings could not be updated. Check the main handler."
      );
    }
  }
};
