const BALL_ANSWERS = [
  "Haan, bilkul.",
  "Abhi chances kam hain.",
  "Baad mein try karo.",
  "100% pakka.",
  "Bilkul nahi."
];

const COMPLEMENTS = [
  "Aapki vibe kaafi solid hai.",
  "Aaj ka din aapke naam hai.",
  "Consistency zabardast hai."
];

module.exports = {
  name: "8ball",
  aliases: ["ship", "complement"],
  category: "fun",
  description: "Fun 8ball, ship meter, and complement commands",

  async execute(sock, msg, ctx) {
    const jid = ctx?.jid || msg?.key?.remoteJid;
    if (!jid) return;

    const cmd = String(ctx?.commandName || "8ball").toLowerCase();

    if (cmd === "complement") {
      const pick = COMPLEMENTS[Math.floor(Math.random() * COMPLEMENTS.length)];
      await sock.sendMessage(jid, { text: `✨ ${pick}` }, { quoted: msg });
      return;
    }

    if (cmd === "ship") {
      const mentions = msg?.message?.extendedTextMessage?.contextInfo?.mentionedJid || [];
      const sender = ctx?.senderJid || msg?.key?.participant || "";
      const p1 = mentions[0] || sender;
      const p2 = mentions[1] || (mentions[0] ? sender : jid);
      const score = Math.floor(Math.random() * 101);
      await sock.sendMessage(
        jid,
        {
          text: `💘 *Ship Meter:* ${score}%`,
          mentions: [p1, p2].filter((x) => x && x.includes("@"))
        },
        { quoted: msg }
      );
      return;
    }

    const q = String(ctx?.argsText || (ctx?.args || []).join(" ") || "").trim();
    if (!q) {
      await sock.sendMessage(jid, { text: "Usage: `.8ball kya aaj deploy successful hoga?`" }, { quoted: msg });
      return;
    }
    const ans = BALL_ANSWERS[Math.floor(Math.random() * BALL_ANSWERS.length)];
    await sock.sendMessage(jid, { text: `🎱 *Q:* ${q}\n*A:* ${ans}` }, { quoted: msg });
  }
};
