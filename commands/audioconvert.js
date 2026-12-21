const fs = require("fs");
const path = require("path");

function loadTomp3() {
  const localPath = path.join(__dirname, "tomp3.js");
  const parentPath = path.join(__dirname, "..", "tomp3.js");
  if (fs.existsSync(localPath)) return require(localPath);
  return require(parentPath);
}

const tomp3Command = loadTomp3();

module.exports = {
  name: "audioconvert",
  aliases: ["aconv"],
  category: "media",

  async execute(ctxOrSock, msg, extra) {
    if (ctxOrSock && ctxOrSock.sock && ctxOrSock.msg) {
      const { sock, msg: m, ...ctx } = ctxOrSock;
      return tomp3Command.execute(sock, m, ctx);
    }

    const ctx = extra?.runtime || extra || {};
    return tomp3Command.execute(ctxOrSock, msg, {
      ...ctx,
      rawText: extra?.rawText || ctx.rawText || ""
    });
  }
};
