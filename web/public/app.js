async function loadStatus() {
  try {
    const res = await fetch("/api/status");
    if (!res.ok) return;
    const data = await res.json();
    document.getElementById("meta").textContent =
      `Owner: ${data.ownerName} | Mode: ${data.mode} | Commands: ${data.commandsCount}`;
    const link = document.getElementById("channelLink");
    link.href = data.channelUrl;
    link.textContent = data.channelName;
  } catch (_err) {
    // Status fetch failed; keep UI usable
  }
}

document.getElementById("btn").addEventListener("click", async () => {
  const sessionId = document.getElementById("sessionId").value.trim() || "default";
  const phoneNumber = document.getElementById("phone").value.trim();
  const msg = document.getElementById("msg");
  const codeEl = document.getElementById("code");
  msg.textContent = "Requesting pairing code...";

  try {
    const res = await fetch("/api/pairing", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ sessionId, phoneNumber }),
    });
    const text = await res.text();
    let data = {};
    try {
      data = JSON.parse(text);
    } catch (_parseErr) {
      data = { error: text || "Invalid server response." };
    }

    if (!res.ok || !data.ok) {
      msg.textContent = data.error || "Failed to generate code.";
      return;
    }
    codeEl.textContent = data.pairingCode;
    msg.textContent = `Session "${data.sessionId}" ready. Link in WhatsApp Linked Devices.`;
  } catch (err) {
    msg.textContent = err?.message || "Network error while requesting pairing code.";
  }
});

loadStatus();
