const form = document.getElementById("pairForm");

const phoneInput = document.getElementById("phone");

const submitBtn = document.getElementById("submitBtn");

const codeBox = document.getElementById("codeBox");

const codeValue = document.getElementById("codeValue");

const copyBtn = document.getElementById("copyBtn");

const statusEl = document.getElementById("status");

form.addEventListener("submit", async event => {

  event.preventDefault();

  const phone = phoneInput.value.replace(/\D/g, "");

  if (!/^[1-9]\d{7,14}$/.test(phone)) {
    statusEl.textContent =
      "Enter a valid number with country code.";

    return;
  }

  submitBtn.disabled = true;

  codeBox.style.display = "none";

  statusEl.textContent =
    "Generating WhatsApp pairing code...";

  try {

    const response = await fetch("/api/pair", {
      method: "POST",

      headers: {
        "Content-Type": "application/json"
      },

      body: JSON.stringify({
        phone
      })
    });

    const data = await response.json();

    if (!response.ok) {
      throw new Error(
        data.error || "Pairing request failed."
      );
    }

    codeValue.textContent = data.pairingCode;

    codeBox.style.display = "block";

    statusEl.textContent =
      "Open WhatsApp > Linked Devices > Link with phone number instead.";

  } catch (error) {

    statusEl.textContent =
      error.message || "Pairing failed.";

  } finally {

    submitBtn.disabled = false;

  }

});

copyBtn.addEventListener("click", async () => {

  const code = codeValue.textContent.trim();

  if (!code) return;

  try {

    if (
      navigator.clipboard &&
      window.isSecureContext
    ) {

      await navigator.clipboard.writeText(code);

    } else {

      const textarea =
        document.createElement("textarea");

      textarea.value = code;

      textarea.style.position = "fixed";

      textarea.style.opacity = "0";

      document.body.appendChild(textarea);

      textarea.focus();

      textarea.select();

      if (!document.execCommand("copy")) {
        throw new Error("Copy failed");
      }

      textarea.remove();

    }

    statusEl.textContent =
      "Pairing code copied successfully.";

  } catch (error) {

    statusEl.textContent =
      "Copy blocked. Press and hold the code to copy manually.";

  }

});
