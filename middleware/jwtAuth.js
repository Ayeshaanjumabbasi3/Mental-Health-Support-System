const jwt = require("jsonwebtoken");
const db = require("../config/db");

const secret = process.env.JWT_SECRET;
if (!secret || Buffer.byteLength(secret.trim()) < 32) {
  throw new Error("Set a fresh JWT_SECRET of at least 32 bytes in .env.");
}

async function authenticate(req, res, next) {
  const bearer = req.get("Authorization")?.match(/^Bearer (\S+)$/i);
  const cookie = req.get("Cookie")?.match(/(?:^|;\s*)mindwell=([^;]+)/);
  const reject = () =>
    req.path.startsWith("/api/") || req.originalUrl.startsWith("/api/")
      ? res.status(401).json({ message: "Please sign in again." })
      : res.redirect("/registration");
  let claims;
  try {
    claims = jwt.verify(bearer?.[1] || cookie?.[1], secret, { algorithms: ["HS256"] });
  } catch {
    return reject();
  }
  if (!Number.isSafeInteger(claims.user_id) || typeof claims.jti !== "string") return reject();
  try {
    const user = await findUser(claims.user_id, claims.jti);
    if (!user) return reject();
    req.user = user;
    req.sessionId = claims.jti;
    next();
  } catch (error) {
    next(error);
  }
}

// Check the current account, role and revocable session on every request.
// Old versions allowed self-assignment. A second operator approval is required.
async function findUser(id, sessionId) {
  const [rows] = await db.execute(
    "SELECT u.user_id, u.username, u.email, r.role_name FROM `User` u " +
      "JOIN UserRole ur ON ur.user_id = u.user_id JOIN `Role` r ON r.role_id = ur.role_id " +
      "JOIN HubSession s ON s.user_id = u.user_id " +
      "WHERE u.user_id = ? AND s.session_id = ? AND s.expires_at > UTC_TIMESTAMP()",
    [id, sessionId],
  );
  if (!rows.length) return null;
  const { user_id, username, email } = rows[0];
  const approved = (process.env.STAFF_USER_IDS || "")
    .split(",")
    .map((s) => s.trim())
    .includes(String(id));
  const roles = rows.map((r) => r.role_name);
  const role = (approved && ["Admin", "Therapist"].find((r) => roles.includes(r))) || "User";
  return { user_id, username, email, role };
}

module.exports = authenticate;
module.exports.findUser = findUser;
module.exports.sign = (user_id, jwtid) => jwt.sign({ user_id }, secret, { jwtid, expiresIn: "12h" });
