(() => {
  const form = document.getElementById("pairForm") || document.querySelector("form");
  const phoneInput = document.getElementById("phoneInput") || document.querySelector('input[type="tel"], input[type="text"]');
  const submitBtn = document.getElementById("pairBtn") || document.querySelector('button[type="submit"]');
  const statusEl = document.getElementById("statusText") || document.getElementById("status");
  const codeEl = document.getElementById("pairingCodeValue") || document.getElementById("codeValue");
  const expiryEl = document.getElementById("expiryText") || document.getElementById("expiresIn");
  const copyBtn = document.getElementById("copyCodeBtn") || document.getElementById("copyBtn");

  let countdownTimer = null;
  let activeSessionId = null;

  function setStatus(text, isError = false) {
    if (!statusEl) return;
    statusEl.textContent = text;
    statusEl.dataset.error = isError ? "true" : "false";
  }

  function startExpiryCountdown(seconds) {
    if (countdownTimer) clearInterval(countdownTimer);
    let remaining = Number(seconds || 0);
    if (!expiryEl || remaining <= 0) return;

    const render = () => {
      expiryEl.textContent = remaining > 0 ? `Expires in ${remaining}s` : "Pairing code expired";
    };
    render();

    countdownTimer = setInterval(() => {
      remaining -= 1;
      render();
      if (remaining <= 0) {
        clearInterval(countdownTimer);
        countdownTimer = null;
      }
    }, 1000);
  }

  async function pollSessionStatus(sessionId) {
    if (!sessionId) return;
    try {
      const res = await fetch(`/api/pair/status/${encodeURIComponent(sessionId)}`);
      const data = await res.json();
      if (res.ok && data.state === "connected") {
        setStatus("WhatsApp linked and connected.", false);
      }
    } catch {}
  }

  if (copyBtn && codeEl) {
    copyBtn.addEventListener("click", async () => {
      const val = (codeEl.textContent || "").trim();
      if (!val || val === "-") return;
      try {
        await navigator.clipboard.writeText(val);
        setStatus("Pairing code copied.", false);
      } catch {
        setStatus("Copy failed. Please copy manually.", true);
      }
    });
  }

  if (form) {
    form.addEventListener("submit", async (e) => {
      e.preventDefault();
      const phone = (phoneInput?.value || "").trim();
      if (!phone) {
        setStatus("Enter WhatsApp number with country code.", true);
        return;
      }

      if (submitBtn) submitBtn.disabled = true;
      setStatus("Requesting pairing code...", false);

      try {
        const res = await fetch("/api/pair", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ phone })
        });
        const data = await res.json();
        const pairingCode = data.pairingCode || data.code || "";

        if (!res.ok || !data.ok || !pairingCode) {
          setStatus(data.error || "Connection Closed", true);
          return;
        }

        activeSessionId = data.sessionId || null;
        if (codeEl) codeEl.textContent = pairingCode;
        setStatus(`State: ${data.state || "pairing"}`, false);
        startExpiryCountdown(data.expiresInSeconds || 300);

        setTimeout(() => pollSessionStatus(activeSessionId), 8000);
      } catch (err) {
        setStatus(err?.message || "Network error while requesting code.", true);
      } finally {
        if (submitBtn) submitBtn.disabled = false;
      }
    });
  }
})();
