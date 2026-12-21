const config = require("../config");
const modeStore = require("../lib/modeStore");
const { isOwner } = require("../lib/permissions");

function persistMode(nextMode, updatedBy) {
  if (typeof modeStore.setMode === "function") {
    return modeStore.setMode(nextMode, updatedBy);
  }
  if (typeof modeStore.writeMode === "function") {
    return modeStore.writeMode(nextMode);
  }
  throw new Error("modeStore setMode/writeMode is unavailable");
}

function readCurrentMode(runtime) {
  if (typeof modeStore.getMode === "function") {
    return modeStore.getMode();
  }
  return runtime?.mode || config.botMode || config.mode || "public";
}

async function runMode(ctx = {}, forcedMode = null) {
  const sock = ctx.sock;
  const msg = ctx.msg;
  const jid = ctx.jid || ctx.chatJid || msg?.key?.remoteJid;
  const senderJid = ctx.senderJid || msg?.key?.participant || jid;
  const isFromMe = Boolean(ctx.isFromMe ?? msg?.key?.fromMe);
  const runtime = ctx.runtime || null;
  const args = Array.isArray(ctx.args) ? ctx.args : [];

  if (!isFromMe && !isOwner(senderJid, sock)) {
    const denyText = "صرف مالک ہی بوٹ کا موڈ تبدیل کر سکتا ہے۔";
    if (sock && jid && typeof sock.sendMessage === "function") {
      await sock.sendMessage(jid, { text: denyText }, msg ? { quoted: msg } : undefined);
    }
    return denyText;
  }

  const next = String(forcedMode || args[0] || "").trim().toLowerCase();

  if (!["public", "private"].includes(next)) {
    const current = String(readCurrentMode(runtime)).toUpperCase();
    const infoText =
      `*SHAHZAD MD Mode*\n` +
      `موجودہ موڈ: *${current}*\n\n` +
      `استعمال:\n` +
      `• \`.mode public\`\n` +
      `• \`.mode private\``;

    if (sock && jid && typeof sock.sendMessage === "function") {
      await sock.sendMessage(jid, { text: infoText }, msg ? { quoted: msg } : undefined);
    }
    return infoText;
  }

  const saved = persistMode(next, senderJid || "owner");
  if (runtime) runtime.mode = saved;

  const replyText =
    saved === "private"
      ? "بوٹ *PRIVATE* موڈ میں چلا گیا ہے۔ اب صرف مالک کی بات مانے گا اور کسی اور کو ریپلائی یا ری ایکٹ نہیں دے گا۔"
      : "بوٹ *PUBLIC* موڈ میں آ گیا ہے۔ اب سب صارفین کمانڈز استعمال کر سکتے ہیں۔";

  if (sock && jid && typeof sock.sendMessage === "function") {
    await sock.sendMessage(jid, { text: replyText }, msg ? { quoted: msg } : undefined);
  }
  return replyText;
}

module.exports = {
  name: "mode",
  aliases: ["botmode"],
  category: "owner",
  ownerOnly: true,
  description: "Switch bot between public and private mode",

  async execute(arg1, arg2, arg3) {
    if (arg1 && typeof arg1 === "object" && (arg1.reply || arg1.chatJid || arg1.jid || arg1.args)) {
      return runMode(arg1, typeof arg2 === "string" ? arg2 : null);
    }
    const sock = arg1;
    const msg = arg2;
    const ctx = arg3 || {};
    return runMode({ ...ctx, sock, msg });
  },

  run: runMode
};
