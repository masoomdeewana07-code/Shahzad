
const LINK_REGEX = /https?:\/\/[^\s]+/i;

function cleanUrl(value) {
  return String(value || "").replace(/[),.\]}]+$/g, "");
}

function extractInviteCode(url, kind) {
  try {
    const parsed = new URL(url);
    const parts = parsed.pathname.split("/").filter(Boolean);
    const host = parsed.hostname.toLowerCase();

    if (
      kind === "group" &&
      host === "chat.whatsapp.com" &&
      parts[0]
    ) {
      return parts[0];
    }

    if (
      kind === "channel" &&
      host.endsWith("whatsapp.com") &&
      parts[0] === "channel" &&
      parts[1]
    ) {
      return parts[1];
    }
  } catch (_) {}

  return null;
}

function typeOfJid(jid) {
  if (String(jid).endsWith("@g.us")) return "Group";
  if (String(jid).endsWith("@newsletter")) return "Channel";
  if (String(jid).endsWith("@s.whatsapp.net")) return "Private Chat";
  return "WhatsApp JID";
}

async function sendJidResult(
  sock,
  chatJid,
  msg,
  title,
  name,
  value
) {
  const safeValue = String(value || "").trim();

  if (!safeValue) {
    throw new Error("WhatsApp did not return a valid JID.");
  }

  const text = [
    `*${title}*`,
    name ? `Name: ${name}` : "",
    "",
    "COPY JID",
    "```text",
    safeValue,
    "```"
  ].filter(Boolean).join("\n");

  await sock.sendMessage(
    chatJid,
    { text },
    { quoted: msg }
  );
}

module.exports = {
  name: "jid",
  aliases: ["getjid", "id"],
  category: "tools",
  description: "Get WhatsApp group or channel JID",

  async execute(sock, msg, ctx = {}) {
    const chatJid = ctx.jid || msg?.key?.remoteJid;
    if (!chatJid) return;

    const input = String(
      ctx.argsText || (ctx.args || []).join(" ") || ""
    ).trim();

    const match = input.match(LINK_REGEX);

    try {
      // No link: return the current chat JID.
      if (!match) {
        await sendJidResult(
          sock,
          chatJid,
          msg,
          `${typeOfJid(chatJid).toUpperCase()} DETAILS`,
          "Current Chat",
          chatJid
        );
        return;
      }

      const url = cleanUrl(match[0]);

      // WhatsApp group invite.
      const groupCode = extractInviteCode(url, "group");

      if (groupCode) {
        if (typeof sock.groupGetInviteInfo !== "function") {
          throw new Error("Group invite lookup is not supported.");
        }

        const info = await sock.groupGetInviteInfo(groupCode);
        const groupJid = info?.id;

        if (
          !groupJid ||
          !String(groupJid).endsWith("@g.us")
        ) {
          throw new Error("WhatsApp did not return a valid group JID.");
        }

        await sendJidResult(
          sock,
          chatJid,
          msg,
          "GROUP DETAILS",
          info.subject || "Unknown Group",
          groupJid
        );
        return;
      }

      // WhatsApp channel invite.
      const channelCode = extractInviteCode(url, "channel");

      if (channelCode) {
        if (typeof sock.newsletterMetadata !== "function") {
          throw new Error("Channel lookup is not supported.");
        }

        const info = await sock.newsletterMetadata(
          "invite",
          channelCode
        );

        const channelJid = info?.id;

        if (
          !channelJid ||
          !String(channelJid).endsWith("@newsletter")
        ) {
          throw new Error("WhatsApp did not return a valid channel JID.");
        }

        await sendJidResult(
          sock,
          chatJid,
          msg,
          "CHANNEL DETAILS",
          info.name || info.subject || "Unknown Channel",
          channelJid
        );
        return;
      }

      await sock.sendMessage(chatJid, {
        text:
          "Unsupported link. Send a WhatsApp group invite link " +
          "or channel invite link."
      }, { quoted: msg });

    } catch (error) {
      console.error("[JID COMMAND ERROR]", error?.stack || error);

      await sock.sendMessage(chatJid, {
        text: `JID lookup failed: ${error?.message || "Unknown error"}`
      }, { quoted: msg }).catch(() => {});
    }
  }
};
