const ROASTS = [
  "کوڈ کم چلتا ہے، اعتماد زیادہ ہے — پر مزہ آتا ہے۔",
  "آپ کا بوٹ تو آن لائن ہے، بس موڈ آف لگتا ہے۔",
  "ایرر بھی آپ سے ڈر کر لاگ میں چھپ جاتا ہے۔"
];

module.exports = {
  name: "coin",
  aliases: ["dice", "pick", "roast"],
  category: "fun",
  description: "Coin flip, dice roll, random picker, and light roast",

  async execute(sock, msg, ctx) {
    const jid = ctx?.jid || msg?.key?.remoteJid;
    if (!jid) return;

    const cmd = String(ctx?.commandName || "coin").toLowerCase();
    const raw = String(ctx?.argsText || (ctx?.args || []).join(" ") || "").trim();

    if (cmd === "dice") {
      const roll = Math.floor(Math.random() * 6) + 1;
      await sock.sendMessage(jid, { text: `🎲 ڈائس پر آیا: *${roll}*` }, { quoted: msg });
      return;
    }

    if (cmd === "pick") {
      const parts = raw.split(/[|,]/).map((s) => s.trim()).filter(Boolean);
      if (parts.length < 2) {
        await sock.sendMessage(jid, { text: "استعمال: `.pick چائے | کافی | پانی`" }, { quoted: msg });
        return;
      }
      const chosen = parts[Math.floor(Math.random() * parts.length)];
      await sock.sendMessage(jid, { text: `🎯 انتخاب: *${chosen}*` }, { quoted: msg });
      return;
    }

    if (cmd === "roast") {
      const pick = ROASTS[Math.floor(Math.random() * ROASTS.length)];
      await sock.sendMessage(jid, { text: `🔥 ${pick}` }, { quoted: msg });
      return;
    }

    const side = Math.random() < 0.5 ? "Heads (چت)" : "Tails (پٹ)";
    await sock.sendMessage(jid, { text: `🪙 سکہ اچھالا گیا: *${side}*` }, { quoted: msg });
  }
};
