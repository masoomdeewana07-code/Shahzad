const form = document.getElementById("pairForm");
const phoneInput = document.getElementById("phone");
const submitBtn = document.getElementById("submitBtn");
const codeBox = document.getElementById("codeBox");
const codeValue = document.getElementById("codeValue");
const copyBtn = document.getElementById("copyBtn");
const statusEl = document.getElementById("status");

form.addEventListener("submit", async (e) => {
  e.preventDefault();
  statusEl.textContent = "Generating pairing code...";
  submitBtn.disabled = true;
  codeBox.style.display = "none";

  try {
    const res = await fetch("/api/pair", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ phone: phoneInput.value }),
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || "Request failed.");

    codeValue.textContent = data.pairingCode;
    codeBox.style.display = "block";
    statusEl.textContent = "Open WhatsApp > Linked Devices > Link with phone number.";
  } catch (err) {
    statusEl.textContent = err.message;
  } finally {
    submitBtn.disabled = false;
  }
});

copyBtn.addEventListener("click", async () => {
  const code = codeValue.textContent.trim();
  if (!code) return;
  try {
    await navigator.clipboard.writeText(code);
    statusEl.textContent = "Pairing code copied.";
  } catch {
    const ta = document.createElement("textarea");
    ta.value = code;
    document.body.appendChild(ta);
    ta.select();
    document.execCommand("copy");
    ta.remove();
    statusEl.textContent = "Pairing code copied.";
  }
});
