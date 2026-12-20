const form = document.getElementById("pairForm");
const phoneInput = document.getElementById("phone");
const submitBtn = document.getElementById("submitBtn");
const codeBox = document.getElementById("codeBox");
const codeValue = document.getElementById("codeValue");
const copyBtn = document.getElementById("copyBtn");
const statusEl = document.getElementById("status");

function setStatus(msg) {
  statusEl.textContent = msg;
}

form.addEventListener("submit", async (e) => {
  e.preventDefault();

  const phone = phoneInput.value.replace(/\D/g, "");
  if (phone.length < 8 || phone.length > 15) {
    setStatus("Valid country code ke saath number likhein (e.g. 923001234567).");
    return;
  }

  submitBtn.disabled = true;
  codeBox.style.display = "none";
  setStatus("Pairing code generate ho raha hai...");

  try {
    const res = await fetch("/api/pair", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ phone })
    });

    const data = await res.json();
    if (!res.ok) {
      throw new Error(data.error || "Pairing request fail ho gayi.");
    }

    if (data.pairingCode) {
      codeValue.textContent = data.pairingCode;
      codeBox.style.display = "block";
      setStatus(
        `Session ${data.sessionId} ready (${data.activeSessions}/${data.maxSessions}).`
      );
    } else {
      codeBox.style.display = "none";
      setStatus(
        `Number ${phone} pehle se linked hai (${data.activeSessions}/${data.maxSessions}).`
      );
    }
  } catch (err) {
    setStatus(err.message || "Server se rabta nahi ho saka.");
  } finally {
    submitBtn.disabled = false;
  }
});

copyBtn.addEventListener("click", async () => {
  const code = codeValue.textContent.trim();
  if (!code) return;

  try {
    if (navigator.clipboard && window.isSecureContext) {
      await navigator.clipboard.writeText(code);
    } else {
      const temp = document.createElement("textarea");
      temp.value = code;
      document.body.appendChild(temp);
      temp.select();
      document.execCommand("copy");
      document.body.removeChild(temp);
    }
    setStatus("Pairing code copy ho gaya.");
  } catch {
    setStatus("Copy nahi ho saka, code ko manually select karke copy karein.");
  }
});
