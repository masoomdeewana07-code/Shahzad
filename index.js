const fs = require("fs");
const path = require("path");
const config = require("./config");
const modeStore = require("./lib/modeStore");
const { handleGroupUpdate } = require("./handlers/group");
const { handleAntiDeleteUpdate } = require("./handlers/antiDelete");

const {
  SessionManager,
  sanitizeSessionId,
  normalizePhone
} = require("./lib/sessionManager");

const { startHttpServer } = require("./server");

const DEFAULT_CHANNEL_JID =
  "120363412390960714@newsletter";

const DEFAULT_CHANNEL_NAME = "SHAHZAD ZAKHMI";

const DEFAULT_DP_URL =
  "https://raw.githubusercontent.com/s21408590-spec/Zakhmi-MD/refs/heads/main/design_02_panel_2.png";

function safeRequire(relPath) {
  try {
    return require(relPath);
  } catch (err) {
    if (
      err?.code === "MODULE_NOT_FOUND" &&
      err?.message?.includes(relPath)
    ) {
      return null;
    }

    console.error(
      `[REQUIRE ERROR] ${relPath}:`,
      err?.message || err
    );

    throw err;
  }
}

const messageHandlerMod =
  safeRequire("./handlers/message") ||
  safeRequire("./handler") ||
  safeRequire("./lib/commandHandler");

function getChannelJid() {
  return (
    process.env.CHANNEL_JID ||
    config.channelJid ||
    DEFAULT_CHANNEL_JID
  );
}

function getChannelName() {
  return (
    process.env.CHANNEL_NAME ||
    config.channelName ||
    DEFAULT_CHANNEL_NAME
  );
}

function getMenuDpUrl() {
  return (
    process.env.MENU_DP_URL ||
    process.env.MENU_IMAGE_URL ||
    config.menuImageUrl ||
    DEFAULT_DP_URL
  );
}

function getBridgeUrl() {
  return String(
    process.env.YT_DOWNLOAD_API_URL ||
    config.ytDownloadApiUrl ||
    ""
  ).trim();
}

/*
 * WhatsApp Newsletter attribution metadata.
 *
 * This keeps newsletter-style forwarding attribution.
 * It does not create a genuine native forwarded post.
 */
function getNewsletterContextInfo() {
  const configuredPostId = Number(
    process.env.CHANNEL_POST_ID ||
    config.channelPostId ||
    1
  );

  const serverMessageId =
    Number.isSafeInteger(configuredPostId) &&
    configuredPostId > 0
      ? configuredPostId
      : 1;

  return {
    forwardingScore: 3,
    isForwarded: true,

    forwardedNewsletterMessageInfo: {
      newsletterJid: getChannelJid(),
      serverMessageId,
      newsletterName: getChannelName()
    }
  };
}

function getLocalMenuImage() {
  const candidates = [
    path.resolve(__dirname, "design_02_panel_2.png"),
    path.resolve(__dirname, "assets", "design_02_panel_2.png"),
    path.resolve(__dirname, "assets", "images", "design_02_panel_2.png"),
    path.resolve(__dirname, "web", "public", "design_02_panel_2.png")
  ];

  for (const file of candidates) {
    try {
      if (fs.existsSync(file) && fs.statSync(file).isFile()) {
        return fs.readFileSync(file);
      }
    } catch (error) {
      console.warn(
        "[DP READ ERROR]",
        error?.message || error
      );
    }
  }

  return null;
}

async function sendActiveNotice(sock, sessionId) {
  const rawSelfJid = String(
    sock?.user?.id ||
    sock?.user?.jid ||
    ""
  ).trim();

  const [rawLocalPart = "", rawDomain = ""] =
    rawSelfJid.split("@");

  const selfNumber = rawLocalPart
    .split(":")[0]
    .replace(/\D/g, "");

  const selfJid = rawDomain
    ? `${selfNumber}@${rawDomain}`
    : selfNumber
      ? `${selfNumber}@s.whatsapp.net`
      : "";

  if (!selfJid) {
    console.warn(
      `[BOT] Could not resolve self JID for ACTIVE notice: ${sessionId}`
    );
    return false;
  }

  const activeMessage = [
    "╭━━〔 SHAHZAD MD 〕━━╮",
    "",
    "✅ WhatsApp account connected successfully.",
    "🟢 Status: ACTIVE",
    "",
    "Your SHAHZAD MD session is now online.",
    "Send .menu to view available commands.",
    "",
    "👑 Owner: SHAHZAD ZAKHMI",
    "",
    "╰━━━━━━━━━━━━━━━━━━╯"
  ].join("\n");

  const newsletterContext = getNewsletterContextInfo();
  const localImage = getLocalMenuImage();
  const dpUrl = getMenuDpUrl();

  let sent = false;

  try {
    const imageContent = localImage
      ? localImage
      : dpUrl
        ? { url: dpUrl }
        : null;

    if (imageContent) {
      await sock.sendMessage(selfJid, {
        image: imageContent,
        mimetype: "image/png",
        caption: activeMessage,
        contextInfo: newsletterContext
      });

      sent = true;
    }
  } catch (imageError) {
    console.error(
      "[ACTIVE DP ERROR]",
      imageError?.message || imageError
    );
  }

  if (!sent) {
    try {
      await sock.sendMessage(selfJid, {
        text: activeMessage,
        contextInfo: newsletterContext
      });

      sent = true;
    } catch (textError) {
      console.error(
        "[ACTIVE NOTICE ERROR]",
        textError?.message || textError
      );
    }
  }

  if (!sent) return false;

  console.log(
    `[BOT] ACTIVE notice sent to connected account: ${sessionId}`
  );

  return true;
}

function loadCommandsFallback(commandsDir) {
  const map = new Map();

  if (!fs.existsSync(commandsDir)) {
    console.error(
      "[LOADER] Commands folder not found:",
      commandsDir
    );

    return map;
  }

  const walk = (dir) => {
    for (const entry of fs.readdirSync(dir, {
      withFileTypes: true
    })) {
      const full = path.join(dir, entry.name);

      if (entry.isDirectory()) {
        if (
          entry.name === "node_modules" ||
          entry.name.startsWith(".")
        ) {
          continue;
        }

        walk(full);
        continue;
      }

      if (
        !entry.isFile() ||
        !entry.name.endsWith(".js") ||
        entry.name.startsWith("_")
      ) {
        continue;
      }

      try {
        const resolved = require.resolve(full);
        delete require.cache[resolved];

        const mod = require(full);
        const cmd = mod?.default || mod;

        if (
          !cmd?.name ||
          typeof cmd.execute !== "function"
        ) {
          continue;
        }

        const key = String(cmd.name)
          .trim()
          .toLowerCase();

        if (!map.has(key)) {
          map.set(key, cmd);
        } else {
          console.warn(
            `[LOADER] Duplicate command skipped: ${key}`
          );
        }

        for (
          const alias of Array.isArray(cmd.aliases)
            ? cmd.aliases
            : []
        ) {
          const aliasKey = String(alias || "")
            .trim()
            .toLowerCase();

          if (!aliasKey) continue;

          if (!map.has(aliasKey)) {
            map.set(aliasKey, cmd);
          } else {
            console.warn(
              `[LOADER] Duplicate alias skipped: ${aliasKey} on ${key}`
            );
          }
        }
      } catch (err) {
        console.warn(
          `[CMD SKIP] ${full}:`,
          err?.message || err
        );
      }
    }
  };

  walk(commandsDir);

  console.log(
    `[LOADER] Fallback registry entries: ${map.size}`
  );

  return map;
}

function resolveCommandLoader() {
  const candidates = [
    "./lib/commandHandler",
    "./loadCommands",
    "./handlers/commands",
    "./handlers/command"
  ];

  for (const rel of candidates) {
    const mod = safeRequire(rel);

    if (!mod) continue;

    if (typeof mod.loadCommands === "function") {
      console.log(
        `[LOADER] Using loadCommands from ${rel}`
      );

      return {
        source: rel,
        load: mod.loadCommands
      };
    }

    if (typeof mod === "function") {
      console.log(
        `[LOADER] Using command loader ${rel}`
      );

      return {
        source: rel,
        load: mod
      };
    }

    if (
      typeof mod.createCommandRegistry === "function"
    ) {
      console.log(
        `[LOADER] Using registry factory ${rel}`
      );

      return {
        source: rel,
        load: () => mod.createCommandRegistry()
      };
    }
  }

  console.warn(
    "[LOADER] Using fallback command loader"
  );

  return {
    source: "fallback",
    load: loadCommandsFallback
  };
}

function getCommandCount(registry) {
  if (registry instanceof Map) {
    return registry.size;
  }

  const primaryCount =
    Number(registry?.primaryCount) || 0;

  const mapSize =
    Number(registry?.commands?.size) || 0;

  const directSize =
    Number(registry?.size) || 0;

  return Math.max(
    primaryCount,
    mapSize,
    directSize
  );
}

async function dispatchIncomingMessage(
  sock,
  msg,
  commands,
  runtimeCtx,
  cfg
) {
  if (
    typeof messageHandlerMod?.handleMessage === "function"
  ) {
    return messageHandlerMod.handleMessage(
      sock,
      msg,
      commands,
      runtimeCtx,
      cfg
    );
  }

  if (
    typeof messageHandlerMod?.executeMessage === "function"
  ) {
    return messageHandlerMod.executeMessage(
      sock,
      msg,
      {
        ...runtimeCtx,
        commands,
        registry: commands,
        config: cfg
      }
    );
  }

  console.error(
    "[MSG ERROR] No compatible message handler found."
  );

  return false;
}

function ensureBaseDirs(cfg = config) {
  const dirs = {
    sessionsDir:
      cfg.sessionsDir ||
      path.resolve(__dirname, "session"),

    dataDir:
      cfg.dataDir ||
      path.resolve(__dirname, "database"),

    tempDir:
      cfg.tempDir ||
      path.resolve(__dirname, "temp"),

    publicDir:
      cfg.publicDir ||
      path.resolve(__dirname, "web/public")
  };

  for (const dir of Object.values(dirs)) {
    if (
      typeof dir === "string" &&
      dir.length > 0
    ) {
      fs.mkdirSync(dir, {
        recursive: true
      });
    }
  }

  return dirs;
}

let cachedRuntime = null;
let bootPromise = null;

const connectedNoticesSent = new Set();

async function startBot(options = {}) {
  if (cachedRuntime) return cachedRuntime;
  if (bootPromise) return bootPromise;

  bootPromise = (async () => {
    const dirs = ensureBaseDirs(config);

    const modeState =
      typeof modeStore.getState === "function"
        ? modeStore.getState()
        : {
            mode: config.botMode,
            prefix: config.prefix
          };

    const commandsDir = path.resolve(
      __dirname,
      "commands"
    );

    if (!fs.existsSync(commandsDir)) {
      throw new Error(
        `Commands directory missing: ${commandsDir}`
      );
    }

    const loader = resolveCommandLoader();

    let commands;

    try {
      commands = await loader.load(commandsDir);
    } catch (err) {
      console.error(
        `[LOADER] ${loader.source} failed:`,
        err?.stack || err
      );

      console.warn(
        "[LOADER] Trying fallback loader..."
      );

      commands = loadCommandsFallback(commandsDir);
    }

    const commandCount =
      getCommandCount(commands);

    console.log(
      "[LOADER] Registry information:",
      {
        source: loader.source,
        primaryCount: commands?.primaryCount,
        mapSize: commands?.commands?.size,
        directSize: commands?.size,
        loadedCount: commandCount,
        errors: commands?.errors?.length || 0
      }
    );

    if (commandCount === 0) {
      console.error(
        "[LOADER] WARNING: No commands registered. Check command exports and folder."
      );
    }

    const sessionManager =
      options.sessionManager ||
      new SessionManager({
        sessionsDir: dirs.sessionsDir,
        dataDir: dirs.dataDir,
        tempDir: dirs.tempDir,
        maxSessions: config.maxSessions,
        pairingCodeTtlSeconds:
          config.pairingCodeTtlSeconds
      });

    const bridgeUrl = getBridgeUrl();
    console.log(
      "[BRIDGE] YT_DOWNLOAD_API_URL configured:",
      Boolean(bridgeUrl)
    );

    const runtime = {
      startedAt: Date.now(),
      ready: false,
      lastError: null,
      mode: modeState.mode || config.botMode,
      prefix: modeState.prefix || config.prefix,
      botName: config.botName,
      ytDownloadApiUrl: bridgeUrl
    };

    const handlers = {
      onConnected: async (sessionId, sock) => {
        console.log(
          `[BOT] Session connected: ${sessionId}`
        );

        try {
          const noticeKey =
            `${sessionId}:${String(sock?.user?.id || "")}`;

          if (
            !connectedNoticesSent.has(noticeKey)
          ) {
            const noticeSent =
              await sendActiveNotice(sock, sessionId);

            if (noticeSent) {
              connectedNoticesSent.add(noticeKey);
            }
          }
        } catch (noticeError) {
          console.error(
            "[BOT] Active notice send failed:",
            noticeError?.message || noticeError
          );
        }

        if (
          sock?.ev &&
          !sock.__shahzadGroupEventsAttached
        ) {
          sock.__shahzadGroupEventsAttached = true;

          sock.ev.on(
            "group-participants.update",
            async (update) => {
              try {
                await handleGroupUpdate(
                  sock,
                  update,
                  sessionId
                );
              } catch (err) {
                console.error(
                  "[GROUP UPDATE ERROR]",
                  err?.message || err
                );
              }
            }
          );
        }

        if (
          sock?.ev &&
          !sock.__shahzadAntiDeleteAttached
        ) {
          sock.__shahzadAntiDeleteAttached = true;

          sock.ev.on("messages.update", async (updates) => {
            try {
              await handleAntiDeleteUpdate(sock, updates);
            } catch (err) {
              console.error(
                "[ANTIDELETE UPDATE ERROR]",
                err?.message || err
              );
            }
          });
        }
      },

      onLoggedOut: async (sessionId) => {
        console.log(
          `[BOT] Session logged out: ${sessionId}`
        );

        if (
          typeof sessionManager.closeSession === "function"
        ) {
          try {
            await sessionManager.closeSession(
              sessionId,
              true
            );
          } catch (err) {
            console.error(
              "[SESSION CLOSE ERROR]",
              err?.message || err
            );
          }
        }
      },

      onMessages: async (
        sessionId,
        sock,
        payload
      ) => {
        const list = Array.isArray(payload?.messages)
          ? payload.messages
          : [];

        for (const msg of list) {
          try {
            await dispatchIncomingMessage(
              sock,
              msg,
              commands,
              {
                ...runtime,
                sessionId,
                store: sock?.store || sessionManager?.store || null
              },
              config
            );
          } catch (err) {
            console.error(
              `[MSG ERROR] ${sessionId}:`,
              err?.stack || err
            );
          }
        }
      }
    };

    runtime.sessionManager = sessionManager;
    runtime.handlers = handlers;

    try {
      if (
        typeof sessionManager.restoreSavedSessions === "function"
      ) {
        await sessionManager.restoreSavedSessions(
          handlers
        );
      }

      runtime.ready = true;
      runtime.lastError = null;
    } catch (err) {
      runtime.ready = false;
      runtime.lastError =
        err?.message || String(err);

      console.error(
        "[MAIN] Session restore failed:",
        err?.stack || err
      );
    }

    cachedRuntime = {
      runtime,
      sessionManager,
      commands,
      handlers,
      config,
      dirs,
      commandCount
    };

    return cachedRuntime;
  })();

  try {
    return await bootPromise;
  } finally {
    bootPromise = null;
  }
}

async function main() {
  const stateRef = {
    runtime: {
      ready: false,
      lastError: null,
      mode: config.botMode,
      prefix: config.prefix,
      ytDownloadApiUrl: getBridgeUrl()
    },

    sessionManager: null,
    handlers: null,
    commandCount: 0
  };

  await startHttpServer(stateRef);

  console.log(
    "[MAIN] Website server started."
  );

  try {
    const bot = await startBot();

    stateRef.runtime = bot.runtime;
    stateRef.sessionManager =
      bot.sessionManager;

    stateRef.handlers = bot.handlers;

    stateRef.commandCount =
      getCommandCount(bot.commands);

    console.log(
      "[MAIN] SHAHZAD MD startup completed."
    );

    console.log(
      `[MAIN] Commands loaded: ${stateRef.commandCount}`
    );
  } catch (err) {
    stateRef.runtime.ready = false;
    stateRef.runtime.lastError =
      err?.message || String(err);

    console.error(
      "[MAIN] Bot startup failed:",
      err?.stack || err
    );

    console.log(
      "[MAIN] Website remains available."
    );
  }
}

module.exports = {
  startBot,
  ensureBaseDirs,
  sanitizeSessionId,
  normalizePhone,
  getRuntime: () => cachedRuntime
};

if (require.main === module) {
  main().catch((err) => {
    console.error(
      "[FATAL STARTUP ERROR]",
      err?.stack || err
    );

    process.exitCode = 1;
  });
}
