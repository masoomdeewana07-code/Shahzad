function ownerAuth(req, res, next) {
  const expectedUser = process.env.PANEL_USER;
  const expectedPass = process.env.PANEL_PASS;

  if (!expectedUser || !expectedPass) {
    return res.status(503).json({ error: "Panel credentials are not configured." });
  }

  const header = req.headers.authorization || "";
  if (!header.startsWith("Basic ")) {
    res.set("WWW-Authenticate", 'Basic realm="SHAHZAD MD Portal"');
    return res.status(401).send("Authentication required");
  }

  const decoded = Buffer.from(header.slice(6), "base64").toString("utf8");
  const idx = decoded.indexOf(":");
  const user = idx >= 0 ? decoded.slice(0, idx) : "";
  const pass = idx >= 0 ? decoded.slice(idx + 1) : "";

  if (user !== expectedUser || pass !== expectedPass) {
    res.set("WWW-Authenticate", 'Basic realm="SHAHZAD MD Portal"');
    return res.status(401).send("Invalid credentials");
  }

  return next();
}

module.exports = ownerAuth;
module.exports.ownerAuth = ownerAuth;
