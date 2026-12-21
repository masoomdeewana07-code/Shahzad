(() => {
  const form = document.getElementById("pairForm") || document.querySelector("form");
  const phoneInput = document.getElementById("phoneInput") || document.querySelector('input[type="tel"], input[type="text"]');
  const submitBtn = document.getElementById("pairBtn") || document.querySelector('button[type="submit"]');
  const statusEl = document.getElementById("statusText") || document.getElementById("status");
  const codeBox = document.querySelector(".codebox") || document.getElementById("codeBox");
  const codeEl = document.getElementById("pairingCodeValue") || document.getElementById("codeValue");
  const expiryEl = document.getElementById("expiryText") || document.getElementById("expiresIn");
  const copyBtn = document.getElementById("copyCodeBtn") || document.getElementById("copyBtn");

  let countdownTimer = null;
  let pollTimer = null;
  let activeSessionId = null;
  let isSubmitting = false;

  function setStatus(text, isError = false) {
    if (!statusEl) return;
    statusEl.textContent = text;
    statusEl.dataset.error = isError ? "true" : "false";
  }

  function setCodeBoxVisible(visible) {
    if (!codeBox) return;
    codeBox.style.display = visible ? "block" : "none";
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

  function stopPolling() {
    if (pollTimer) {
      clearInterval(pollTimer);
      pollTimer = null;
    }
  }

  async function pollSessionStatus(sessionId) {
    if (!sessionId) return;
    try {
      const res = await fetch(`/api/pair/status/${encodeURIComponent(sessionId)}`, { cache: "no-store" });
      const data = await res.json();
      if (!res.ok) return;

      if (data.state === "connected") {
        setStatus("WhatsApp connected.", false);
        stopPolling();
      } else if (data.state === "logged_out") {
        setStatus("Session logged out.", true);
        stopPolling();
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
      if (isSubmitting) return;

      const phone = (phoneInput?.value || "").trim();
      if (!phone) {
        setStatus("Enter WhatsApp number with country code.", true);
        return;
      }

      isSubmitting = true;
      if (submitBtn) submitBtn.disabled = true;
      stopPolling();
      setStatus("Requesting pairing code...", false);

      try {
        const res = await fetch("/api/pair", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          cache: "no-store",
          body: JSON.stringify({ phone })
        });
        const data = await res.json();
        const pairingCode = data.pairingCode || data.code || "";

        if (!res.ok || !data.ok || !pairingCode) {
          setCodeBoxVisible(false);
          const codePart = data.statusCode ? ` (code ${data.statusCode})` : "";
          setStatus(`${data.error || "Connection Closed"}${codePart}`, true);
          return;
        }

        activeSessionId = data.sessionId || null;
        if (codeEl) codeEl.textContent = pairingCode;
        setCodeBoxVisible(true);
        setStatus(`State: ${data.state || "pairing"}`, false);
        startExpiryCountdown(data.expiresInSeconds || 300);

        if (activeSessionId) {
          pollTimer = setInterval(() => pollSessionStatus(activeSessionId), 5000);
        }
      } catch (err) {
        setCodeBoxVisible(false);
        setStatus(err?.message || "Network error while requesting code.", true);
      } finally {
        isSubmitting = false;
        if (submitBtn) submitBtn.disabled = false;
      }
    });
  }
})();
