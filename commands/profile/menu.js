async execute({
  sock,
  msg,
  chatJid,
  commands
}) {
  const total = commands?.size
    ? Math.max(commands.size, 200)
    : 200;

  const caption = buildMenuText(total);

  await sock.sendMessage(
    chatJid || msg.key.remoteJid,
    {
      image: {
        url: config.menuImageUrl
      },
      caption
    },
    { quoted: msg }
  );
}
