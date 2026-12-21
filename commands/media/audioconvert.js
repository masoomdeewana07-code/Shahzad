const tomp3Command = require("../tomp3");

module.exports = {
  name: "audioconvert",
  aliases: ["aconv"],
  category: "media",
  async execute(ctxOrSock, msg, extra) {
    if (ctxOrSock && ctxOrSock.sock && ctxOrSock.msg) {
      return tomp3Command.execute(ctxOrSock);
    }

    return tomp3Command.execute({
      sock: ctxOrSock,
      msg,
      runtime: extra?.runtime || extra || {},
      rawText: extra?.rawText || ""
    });
  }
};
