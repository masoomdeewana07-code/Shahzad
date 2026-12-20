require("dotenv").config();

const { startBot } = require("./main");
const { handleFatalError } = require("./handlers/error");

console.log("Starting SHAHZAD MD Pairing Server...");

startBot()
  .then(({ commands, runtime }) => {
    console.log(
      `SHAHZAD MD Server ready | Mode: ${runtime.mode} | Commands: ${commands.size}`
    );
  })
  .catch((error) => {
    console.error("SERVER START ERROR:", error);
    handleFatalError("serverStart", error);
  });
