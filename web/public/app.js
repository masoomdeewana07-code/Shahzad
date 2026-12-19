async function loadStatus() {
  const res = await fetch("/api/status");
  if (!res.ok) return;
  const data = await res.json();
  document.getElementById("meta").textContent =
    `Owner: ${data.ownerName} | Mode: ${data.mode} | Commands: ${data.commandsCount}`;
  const link = document.getElementById("channelLink");
  link.href = data.channelUrl;
  link.textContent = data.channelName;
}

document.getElementById("btn").addEventListener("click", async () => {
  const sessionId = document.getElementById("sessionId").value.trim() || "default";
  const phoneNumber = document.getElementById("phone").value.trim();
  const msg = document.getElementById("msg");
  msg.textContent = "Requesting pairing code...";

  const res = await fetch("/api/pairing", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ sessionId, phoneNumber }),
  });
  const data = await res.json();

  if (!res.ok || !data.ok) {
    msg.textContent = data.error || "Failed to generate code.";
    return;
  }
  document.getElementById("code").textContent = data.pairingCode;
  msg.textContent = `Session "${data.sessionId}" ready. Link in WhatsApp Linked Devices.`;
});

loadStatus();
