const fs = require("fs");
const path = require("path");
const config = require("../config");

const {
  sendVoicePayload
} = require("../lib/voiceHelper");

let botControl = null;

try {
  botControl = require("../lib/botControl");
} catch (error) {
  console.error("[MENU CONTROL LOAD ERROR]", error.message);
}

const CHANNEL_URL =
  "https://whatsapp.com/channel/0029Vb9kgmeId7nQ2BCcte22";

const CHANNEL_JID =
  "120363412390960714@newsletter";

const MENU_IMAGE_PATH = path.join(
  __dirname,
  "..",
  "design_02_panel_2.png"
);

function getControlStoreSafe() {
  try {
    return botControl?.ensureControlStore?.() || null;
  } catch (error) {
    console.error("[MENU CONTROL ERROR]", error);
    return null;
  }
}

function formatUptimeShort(seconds = process.uptime()) {
  const s = Math.max(0, Math.floor(Number(seconds) || 0));

  return `${Math.floor(s / 3600)}h ${Math.floor((s % 3600) / 60)}m ${s % 60}s`;
}

function getRegistry(ctx) {
  return ctx.registry || ctx.commands || ctx.commandMap || null;
}

function getCommandEntries(registry) {
  let commandMap = null;

  if (registry?.commands instanceof Map) {
    commandMap = registry.commands;
  } else if (registry instanceof Map) {
    commandMap = registry;
  }

  if (!commandMap) return [];

  const entries = [];

  for (const [key, command] of commandMap.entries()) {
    if (!command || typeof command.execute !== "function") {
      continue;
    }

    const name = String(command.name || key)
      .trim()
      .toLowerCase();

    if (!name) continue;

    entries.push({
      name,
      category: String(command.category || "Other").trim()
    });
  }

  return entries.sort((a, b) =>
    a.category.localeCompare(b.category) ||
    a.name.localeCompare(b.name)
  );
}

function buildSections(entries, prefix) {
  const groups = new Map();

  for (const item of entries) {
    const category = item.category || "Other";

    if (!groups.has(category)) {
      groups.set(category, []);
    }

    groups.get(category).push(item.name);
  }

  const sections = [];

  for (const [category, commands] of groups.entries()) {
    const unique = [...new Set(commands)];

    sections.push(
      `╭━━〔 ${category.toUpperCase()} 〕━━╮`
    );

    for (const command of unique) {
      sections.push(`┃  ${prefix}${command}`);
    }

    sections.push("╰━━━━━━━━━━━━━━━━━━╯");
    sections.push("");
  }

  return sections;
}

function buildMenuText(ctx = {}) {
  const prefix = ctx.prefix || config.prefix || ".";
  const botName = config.botName || "SHAHZAD MD";
  const ownerName = config.ownerName || "SHAHZAD ZAKHMI";

  const store = getControlStoreSafe();

  const mode = String(
    store?.mode ||
    ctx.mode ||
    config.botMode ||
    "public"
  ).toUpperCase();

  const entries = getCommandEntries(getRegistry(ctx));

  const lines = [
    "╔══════════════════════════════╗",
    `       ✨ *${botName}* ✨`,
    "╠══════════════════════════════╣",
    `┃ 👑 Creator: ${ownerName}`,
    "┃",
    "┃ 🟢 Status: ONLINE",
    `┃ ⚙️ Mode: ${mode}`,
    `┃ 🔹 Prefix: ${prefix}`,
    `┃ ⏱️ Uptime: ${formatUptimeShort()}`,
    `┃ 📋 Commands: ${entries.length}`,
    "╚══════════════════════════════╝",
    "",
    "👇 *SHAHZAD MD COMMAND MENU*",
    ""
  ];

  lines.push(...buildSections(entries, prefix));

  lines.push(
    "╭━━〔 📢 OFFICIAL CHANNEL 〕━━╮",
    "┃",
    "┃ Follow Shahzad Zakhmi",
    `┃ ${CHANNEL_URL}`,
    "┃",
    `┃ Channel JID: ${CHANNEL_JID}`,
    "┃",
    "╰━━━━━━━━━━━━━━━━━━━━╯",
    "",
    "✨ Thank you for using SHAHZAD MD.",
    `👑 Created By: ${ownerName}`
  );

  return lines.join("\n");
}

module.exports = {
  name: "menu",
  aliases: ["m", "help", "list"],
  category: "general",
  description: "Show SHAHZAD MD command menu",

  async execute(sock, msg, ctx = {}) {
    const jid = ctx.jid || msg?.key?.remoteJid;
    if (!jid) return;

    const menuText = buildMenuText(ctx);

    try {
      if (fs.existsSync(MENU_IMAGE_PATH)) {
        const imageBuffer = fs.readFileSync(MENU_IMAGE_PATH);

        await sock.sendMessage(
          jid,
          {
            image: imageBuffer,
            caption: menuText
          },
          { quoted: msg }
        );
      } else {
        console.error(
          "[MENU] design_02_panel_2.png was not found."
        );

        await sock.sendMessage(
          jid,
          { text: menuText },
          { quoted: msg }
        );
      }
    } catch (error) {
      console.error("[MENU SEND ERROR]", error?.stack || error);

      await sock.sendMessage(
        jid,
        { text: menuText },
        { quoted: msg }
      ).catch(() => {});
    }

    // Keep the existing menu voice note.
    try {
      const result = await sendVoicePayload(
        sock,
        jid,
        "menu",
        msg,
        { ptt: true }
      );

      if (!result?.ok) {
        console.error(
          "[MENU VOICE ERROR]",
          result?.reason || "Voice could not be sent."
        );
      }
    } catch (error) {
      console.error("[MENU VOICE ERROR]", error?.stack || error);
    }
  }
};
