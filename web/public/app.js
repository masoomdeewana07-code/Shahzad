(() => {
  "use strict";

  const form = document.getElementById("pairForm");
  const phoneInput = document.getElementById("phone");
  const countrySelect = document.getElementById("country");
  const submitBtn = document.getElementById("submitBtn");
  const statusEl = document.getElementById("status");
  const codeBox = document.getElementById("codeBox");
  const codeEl = document.getElementById("codeValue");
  const expiryEl = document.getElementById("expiryText");
  const copyBtn = document.getElementById("copyBtn");
  const liveStatus = document.getElementById("liveStatus");
  const liveText = document.getElementById("liveText");


  const COUNTRIES = [
    ["Afghanistan","93"],["Albania","355"],["Algeria","213"],["American Samoa","1"],
    ["Andorra","376"],["Angola","244"],["Anguilla","1"],["Antigua and Barbuda","1"],
    ["Argentina","54"],["Armenia","374"],["Aruba","297"],["Australia","61"],
    ["Austria","43"],["Azerbaijan","994"],["Bahamas","1"],["Bahrain","973"],
    ["Bangladesh","880"],["Barbados","1"],["Belarus","375"],["Belgium","32"],
    ["Belize","501"],["Benin","229"],["Bermuda","1"],["Bhutan","975"],
    ["Bolivia","591"],["Bosnia and Herzegovina","387"],["Botswana","267"],["Brazil","55"],
    ["British Virgin Islands","1"],["Brunei","673"],["Bulgaria","359"],["Burkina Faso","226"],
    ["Burundi","257"],["Cambodia","855"],["Cameroon","237"],["Canada","1"],
    ["Cape Verde","238"],["Cayman Islands","1"],["Central African Republic","236"],["Chad","235"],
    ["Chile","56"],["China","86"],["Colombia","57"],["Comoros","269"],["Congo","242"],
    ["Cook Islands","682"],["Costa Rica","506"],["Croatia","385"],["Cuba","53"],
    ["Cyprus","357"],["Czechia","420"],["Denmark","45"],["Djibouti","253"],
    ["Dominica","1"],["Dominican Republic","1"],["Ecuador","593"],["Egypt","20"],
    ["El Salvador","503"],["Equatorial Guinea","240"],["Eritrea","291"],["Estonia","372"],
    ["Eswatini","268"],["Ethiopia","251"],["Fiji","679"],["Finland","358"],
    ["France","33"],["French Guiana","594"],["Gabon","241"],["Gambia","220"],
    ["Georgia","995"],["Germany","49"],["Ghana","233"],["Gibraltar","350"],
    ["Greece","30"],["Greenland","299"],["Grenada","1"],["Guadeloupe","590"],
    ["Guam","1"],["Guatemala","502"],["Guinea","224"],["Guinea-Bissau","245"],
    ["Guyana","592"],["Haiti","509"],["Honduras","504"],["Hong Kong","852"],
    ["Hungary","36"],["Iceland","354"],["India","91"],["Indonesia","62"],
    ["Iran","98"],["Iraq","964"],["Ireland","353"],["Israel","972"],
    ["Italy","39"],["Jamaica","1"],["Japan","81"],["Jordan","962"],
    ["Kazakhstan","7"],["Kenya","254"],["Kiribati","686"],["Kosovo","383"],
    ["Kuwait","965"],["Kyrgyzstan","996"],["Laos","856"],["Latvia","371"],
    ["Lebanon","961"],["Lesotho","266"],["Liberia","231"],["Libya","218"],
    ["Liechtenstein","423"],["Lithuania","370"],["Luxembourg","352"],["Macao","853"],
    ["Madagascar","261"],["Malawi","265"],["Malaysia","60"],["Maldives","960"],
    ["Mali","223"],["Malta","356"],["Marshall Islands","692"],["Martinique","596"],
    ["Mauritania","222"],["Mauritius","230"],["Mexico","52"],["Micronesia","691"],
    ["Moldova","373"],["Monaco","377"],["Mongolia","976"],["Montenegro","382"],
    ["Morocco","212"],["Mozambique","258"],["Myanmar","95"],["Namibia","264"],
    ["Nauru","674"],["Nepal","977"],["Netherlands","31"],["New Caledonia","687"],
    ["New Zealand","64"],["Nicaragua","505"],["Niger","227"],["Nigeria","234"],
    ["Niue","683"],["North Korea","850"],["North Macedonia","389"],["Norway","47"],
    ["Oman","968"],["Pakistan","92"],["Palau","680"],["Palestine","970"],
    ["Panama","507"],["Papua New Guinea","675"],["Paraguay","595"],["Peru","51"],
    ["Philippines","63"],["Poland","48"],["Portugal","351"],["Puerto Rico","1"],
    ["Qatar","974"],["Romania","40"],["Russia","7"],["Rwanda","250"],
    ["Saint Kitts and Nevis","1"],["Saint Lucia","1"],["Saint Vincent and the Grenadines","1"],
    ["Samoa","685"],["San Marino","378"],["Sao Tome and Principe","239"],["Saudi Arabia","966"],
    ["Senegal","221"],["Serbia","381"],["Seychelles","248"],["Sierra Leone","232"],
    ["Singapore","65"],["Slovakia","421"],["Slovenia","386"],["Solomon Islands","677"],
    ["Somalia","252"],["South Africa","27"],["South Korea","82"],["South Sudan","211"],
    ["Spain","34"],["Sri Lanka","94"],["Sudan","249"],["Suriname","597"],
    ["Sweden","46"],["Switzerland","41"],["Syria","963"],["Taiwan","886"],
    ["Tajikistan","992"],["Tanzania","255"],["Thailand","66"],["Timor-Leste","670"],
    ["Togo","228"],["Tonga","676"],["Trinidad and Tobago","1"],["Tunisia","216"],
    ["Turkey","90"],["Turkmenistan","993"],["Tuvalu","688"],["Uganda","256"],
    ["Ukraine","380"],["United Arab Emirates","971"],["United Kingdom","44"],["United States","1"],
    ["Uruguay","598"],["Uzbekistan","998"],["Vanuatu","678"],["Vatican City","39"],
    ["Venezuela","58"],["Vietnam","84"],["Yemen","967"],["Zambia","260"],["Zimbabwe","263"]
  ];

  function populateCountries() {
    if (!countrySelect) return;
    for (const [name, code] of COUNTRIES) {
      const option = document.createElement("option");
      option.value = code;
      option.textContent = `${name} (+${code})`;
      countrySelect.appendChild(option);
    }
  }

  function normalizePhoneInput(raw) {
    const rawText = String(raw || "").trim();
    let digits = rawText.replace(/\D/g, "");
    const explicitlyInternational = rawText.startsWith("+") || rawText.startsWith("00");
    if (rawText.startsWith("00")) digits = digits.replace(/^00/, "");
    if (explicitlyInternational) return digits;

    const selectedCode = countrySelect?.value || "auto";
    if (selectedCode === "auto") return digits;

    if (digits.startsWith(selectedCode) && digits.length >= 8) {
      return digits;
    }

    // Most national formats use a trunk zero; Italy is an exception.
    if (selectedCode !== "39") digits = digits.replace(/^0+/, "");
    return `${selectedCode}${digits}`;
  }

  populateCountries();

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

    const phone = normalizePhoneInput(phoneInput?.value || "");
    if (!/^\d{8,15}$/.test(phone)) {
      setStatus("Enter a valid number (8–15 digits after adding the country calling code).", true);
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
