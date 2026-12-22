function getPoolForCategory(category = "me") {
  const cat = String(category).toLowerCase() === "love"
    ? "lo"
    : String(category).toLowerCase();

  const db = ensureVoiceDb();
  const custom = db[cat] || [];

  if (cat === "me") {
    const dirFiles = [];

    for (const folder of [
      AUDIO_DIR,
      path.join(AUDIO_DIR, "me")
    ]) {
      try {
        if (!fs.existsSync(folder)) continue;

        for (const file of fs.readdirSync(folder)) {
          const fullPath = path.join(folder, file);

          if (
            fs.statSync(fullPath).isFile() &&
            /\.(mp3|ogg|opus|m4a|wav)$/i.test(file) &&
            !RESERVED_OTHER_FILES.has(file.toLowerCase())
          ) {
            dirFiles.push(fullPath);
          }
        }
      } catch (err) {
        console.error("[VOICE SCAN ERROR]", err.message);
      }
    }

    const combined = [
      ...new Set([...custom, ...dirFiles, ...DEFAULT_ME_FILES])
    ];

    const pool = combined.map(resolveAudioSource).filter(Boolean);

    console.log(`[VOICE] me files found: ${pool.length}`);

    return pool;
  }

  const defaults = {
    owner: [process.env.OWNER_AUDIO_URL, "AUD-20261212-WA0051.mp3"],
    lo: [process.env.LO_AUDIO_URL, "AUD-20261221-WA0035.opus"],
    menu: [process.env.MENU_AUDIO_URL, "AUD-20261212-WA0052.mp3"]
  };

  return [...new Set([
    ...custom,
    ...(defaults[cat] || [])
  ].filter(Boolean))].map(resolveAudioSource).filter(Boolean);
}
