
require("dotenv").config();

console.log("Starting SHAHZAD MD Pairing Server...");

try {
  require("./main");
} catch (error) {
  console.error("SERVER START ERROR:", error);
  process.exit(1);
}
