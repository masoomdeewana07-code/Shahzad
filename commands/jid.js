const LINK_REGEX = /https?:\/\/[^\s]+/i;

function extractCode(url, type) {
  try {
    const parsed = new URL(url);
    const parts = parsed.pathname.split("/").filter(Boolean);

    if (type === "group") {
      if (
        parsed.hostname.includes("chat.whatsapp.com") &&
        parts[0]
      ) {
        return parts[0];
      }
    }

    if (type === "channel") {
      if (
        parsed.hostname.includes("whatsapp.com") &&
        parts[0] === "channel" &&
        parts[1]
      ) {
        return parts[1];
      }
    }
  } catch (_) {}

  return null;
}

module.exports = {
  name: "jid",
  aliases: ["getjid", "id"],
  category: "tools",
  description: "Get WhatsApp group or channel JID",

  async execute(sock, msg, ctx = {}) {
    const jid = ctx.jid || msg?.key?.remoteJid;
    if (!jid) return;

    const input = String(ctx.argsText || "").trim();
    const match = input.match(LINK_REGEX);

    try {
      // No link: show current chat JID
      if (!match) {
        await sock.sendMessage(
          jid,
          {
            text:
              `Chat JID: ${jid}\n` +
              `Chat Type: ${
                jid.endsWith("@g.us")
                  ? "Group"
                  : jid.endsWith("@newsletter")
                  ? "Channel"
                  : "Private Chat"
              }`
          },
          { quoted: msg }
        );
        return;
      }

      const url = match[0].replace(/[),.]+$/, "");

      // Group invite link
      const groupCode = extractCode(url, "group");

      if (groupCode) {
        if (typeof sock.groupGetInviteInfo !== "function") {
          throw new Error("Group invite lookup is not supported by this connection.");
        }

        const info = await sock.groupGetInviteInfo(groupCode);
        const groupJid = info?.id;

        if (!groupJid) {
          throw new Error("Group JID was not returned.");
        }

        await sock.sendMessage(
          jid,
          {
            text:
              `GROUP INFORMATION\n\n` +
              `Name: ${info.subject || "Unknown"}\n` +
              `JID: ${groupJid}`
          },
          { quoted: msg }
        );
        return;
      }

      // Channel invite link
      const channelCode = extractCode(url, "channel");

      if (channelCode) {
        if (typeof sock.newsletterMetadata !== "function") {
          throw new Error("Channel lookup is not supported by this connection.");
        }

        const info = await sock.newsletterMetadata(
          "invite",
          channelCode
        );

        const channelJid = info?.id;

        if (!channelJid) {
          throw new Error("Channel JID was not returned.");
        }

        await sock.sendMessage(
          jid,
          {
            text:
              `CHANNEL INFORMATION\n\n` +
              `Name: ${info.name || info.subject || "Unknown"}\n` +
              `JID: ${channelJid}`
          },
          { quoted: msg }
        );
        return;
      }

      await sock.sendMessage(
        jid,
        {
          text: "Unsupported WhatsApp link. Please send a valid group or channel invite link."
        },
        { quoted: msg }
      );

    } catch (error) {
      console.error("[JID COMMAND ERROR]", error);

      await sock.sendMessage(
        jid,
        {
          text: `JID lookup failed: ${error.message || "Unknown error"}`
        },
        { quoted: msg }
      );
    }
  }
};
