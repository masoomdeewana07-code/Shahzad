(() => {
  "use strict";

  const form = document.getElementById("pairForm");
  const phoneInput = document.getElementById("phone");
  const submitBtn = document.getElementById("submitBtn");
  const statusEl = document.getElementById("status");
  const codeBox = document.getElementById("codeBox");
  const codeEl = document.getElementById("codeValue");
  const expiryEl = document.getElementById("expiryText");
  const copyBtn = document.getElementById("copyBtn");
  const liveStatus = document.getElementById("liveStatus");
  const liveText = document.getElementById("liveText");

  let countdownTimer = null;
  let pollTimer = null;
  let activeSessionId = null;
  let isSubmitting = false;

  const botDp = document.getElementById("botDp");
  botDp?.addEventListener("error", () => {
    if (botDp.dataset.fallbackUsed === "1") return;
    botDp.dataset.fallbackUsed = "1";
    botDp.src = "/design_02_panel_2.png";
  });

  function setStatus(message, isError = false) {
    if (!statusEl) return;
    statusEl.textContent = message;
    statusEl.dataset.error = isError ? "true" : "false";
  }

  function setLive(online) {
    liveStatus?.classList.toggle("online", online);
    liveStatus?.classList.toggle("offline", !online);
    if (liveText) liveText.textContent = online ? "BOT SERVER ONLINE" : "BOT SERVER OFFLINE";
  }

  function formatUptime(seconds) {
    const s = Math.max(0, Number(seconds) || 0);
    const days = Math.floor(s / 86400);
    const hours = Math.floor((s % 86400) / 3600);
    const mins = Math.floor((s % 3600) / 60);
    if (days) return `${days}d ${hours}h`;
    if (hours) return `${hours}h ${mins}m`;
    return `${mins}m`;
  }

  async function refreshDashboard() {
    try {
      const response = await fetch("/api/status", { cache: "no-store" });
      const data = await response.json();
      const stats = data.stats || {};
      const online = Boolean(data.botReady);
      setLive(online);

      const connected = document.getElementById("connectedSessions");
      const saved = document.getElementById("savedSessions");
      const commands = document.getElementById("commandCount");
      const uptime = document.getElementById("uptime");

      if (connected) connected.textContent = Number(stats.connectedSessions || 0);
      if (saved) saved.textContent = Number(stats.savedSessions || 0);
      if (commands) commands.textContent = Number(data.commandCount || 0);
      if (uptime) uptime.textContent = formatUptime(data.uptimeSec);

      const dp = document.getElementById("botDp");
      if (dp && data.dpUrl && dp.dataset.configuredUrl !== data.dpUrl) {
        dp.dataset.configuredUrl = data.dpUrl;
        dp.dataset.fallbackUsed = "0";
        dp.src = data.dpUrl;
      }
    } catch {
      setLive(false);
    }
  }

  function startExpiryCountdown(seconds) {
    if (countdownTimer) clearInterval(countdownTimer);
    let remaining = Number(seconds || 0);
    if (!expiryEl || remaining <= 0) return;

    const render = () => {
      expiryEl.textContent = remaining > 0
        ? `Expires in ${remaining}s`
        : "Pairing code expired. Request a new code.";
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
    if (pollTimer) clearInterval(pollTimer);
    pollTimer = null;
  }

  async function pollSessionStatus(sessionId) {
    if (!sessionId) return;
    try {
      const response = await fetch(`/api/pair/status/${encodeURIComponent(sessionId)}`, { cache: "no-store" });
      const data = await response.json();
      if (!response.ok) return;

      if (data.state === "connected") {
        setStatus("WhatsApp account connected successfully.", false);
        stopPolling();
        refreshDashboard();
      } else if (data.state === "logged_out") {
        setStatus("This session has been logged out.", true);
        stopPolling();
      } else if (data.state === "failed") {
        setStatus(data.lastError || "Pairing failed. Request a new code.", true);
        stopPolling();
      }
    } catch {}
  }

  copyBtn?.addEventListener("click", async () => {
    const value = (codeEl?.textContent || "").trim();
    if (!value || value === "-") return;
    try {
      await navigator.clipboard.writeText(value);
      setStatus("Pairing code copied.", false);
    } catch {
      setStatus("Copy failed. Please copy the code manually.", true);
    }
  });

  form?.addEventListener("submit", async (event) => {
    event.preventDefault();
    if (isSubmitting) return;

    const phone = String(phoneInput?.value || "").replace(/\D/g, "");
    if (!/^\d{8,15}$/.test(phone)) {
      setStatus("Enter a valid international number with country calling code (8–15 digits).", true);
      return;
    }

    isSubmitting = true;
    if (submitBtn) submitBtn.disabled = true;
    stopPolling();
    if (codeBox) codeBox.style.display = "none";
    setStatus("Requesting pairing code...", false);

    try {
      const response = await fetch("/api/pair", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        cache: "no-store",
        body: JSON.stringify({ phone })
      });
      const data = await response.json();
      const pairingCode = data.pairingCode || data.code || "";

      if (!response.ok || !data.ok || !pairingCode) {
        setStatus(data.error || "Unable to generate a pairing code.", true);
        return;
      }

      activeSessionId = data.sessionId || null;
      if (codeEl) codeEl.textContent = pairingCode;
      if (codeBox) codeBox.style.display = "block";
      setStatus("Pairing code generated. Enter it in WhatsApp Linked Devices.", false);
      startExpiryCountdown(data.expiresInSeconds || 300);

      if (activeSessionId) {
        pollTimer = setInterval(() => pollSessionStatus(activeSessionId), 4000);
      }
    } catch (error) {
      setStatus(error?.message || "Network error while requesting pairing code.", true);
    } finally {
      isSubmitting = false;
      if (submitBtn) submitBtn.disabled = false;
    }
  });

  refreshDashboard();
  setInterval(refreshDashboard, 5000);
})();
