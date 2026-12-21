const http = require("http");
const config = require("./config");
const { createHttpApp } = require("./health");

function startHttpServer(stateRef) {
  const app = createHttpApp(stateRef);
  const server = http.createServer(app);

  return new Promise((resolve, reject) => {
    server.once("error", reject);
    server.listen(config.port, config.host, () => {
      console.log(`[SERVER] ${config.botName} listening on ${config.host}:${config.port}`);
      console.log(`[SERVER] Serving static files from: ${config.publicDir}`);
      resolve({ app, server });
    });
  });
}

module.exports = { startHttpServer };
