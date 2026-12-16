const express = require("express");
const bcrypt = require("bcryptjs");
const { randomUUID } = require("node:crypto");
const db = require("../config/db");
const auth = require("../middleware/jwtAuth");
const router = express.Router();

const normalize = (value) => (typeof value === "string" ? value.trim() : "");
const cookie = {
  httpOnly: true,
  sameSite: "strict",
  secure: process.env.NODE_ENV === "production",
  path: "/",
};

router.post("/signup", async (req, res, next) => {
  const { password, role_name = "User" } = req.body;
  const name = normalize(req.body.name);
  const email = normalize(req.body.email).toLowerCase();
  if (
    role_name !== "User" ||
    !name ||
    name.length > 100 ||
    email.length > 254 ||
    !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) ||
    typeof password !== "string" ||
    password.trim().length < 8 ||
    Buffer.byteLength(password) > 72
  ) {
    return res
      .status(400)
      .json({ message: "Use a valid name and email, and a password of 8–72 bytes." });
  }
  let conn;
  try {
    const hash = await bcrypt.hash(password, 12);
    conn = await db.getConnection();
    await conn.beginTransaction();
    const [roles] = await conn.execute("SELECT role_id FROM `Role` WHERE role_name = 'User'");
    if (!roles.length) throw new Error("Missing User role");
    const [user] = await conn.execute("INSERT INTO `User` (username,email,password) VALUES (?,?,?)", [
      name,
      email,
      hash,
    ]);
    await conn.execute("INSERT INTO UserRole (user_id,role_id) VALUES (?,?)", [
      user.insertId,
      roles[0].role_id,
    ]);
    await conn.commit();
    res.status(201).json({ message: "Account created. Please sign in." });
  } catch (error) {
    if (conn) await conn.rollback().catch(() => conn.destroy());
    if (error.code === "ER_DUP_ENTRY")
      return res.status(409).json({ message: "Email already registered." });
    next(error);
  } finally {
    conn?.release();
  }
});

router.post("/login", async (req, res, next) => {
  const email = normalize(req.body.email).toLowerCase();
  const { password } = req.body;
  if (!email || email.length > 254 || typeof password !== "string" || !password) {
    return res.status(400).json({ message: "Enter your email and password." });
  }
  try {
    const [[user]] = await db.execute("SELECT user_id,password FROM `User` WHERE email = ?", [email]);
    if (!user || !(await bcrypt.compare(password, user.password))) {
      return res.status(401).json({ message: "Incorrect email or password." });
    }
    const id = user.user_id;
    const sid = randomUUID();
    await db.execute("DELETE FROM HubSession WHERE expires_at <= UTC_TIMESTAMP()");
    await db.execute("INSERT INTO HubSession VALUES (?,?,DATE_ADD(UTC_TIMESTAMP(), INTERVAL 12 HOUR))", [
      sid,
      id,
    ]);
    const account = await auth.findUser(id, sid);
    if (!account)
      return res
        .status(403)
        .json({ message: "Account has no assigned role. Contact the administrator." });
    await db.execute("UPDATE `User` SET last_login = CURRENT_TIMESTAMP WHERE user_id = ?", [id]);
    const token = auth.sign(id, sid);
    res.cookie("mindwell", token, { ...cookie, maxAge: 43200000 });
    res.json({ role: account.role, token });
  } catch (error) {
    next(error);
  }
});

router.get("/me", auth, (req, res) => res.json(req.user));
router.post("/logout", auth, async (req, res, next) => {
  try {
    await db.execute("DELETE FROM HubSession WHERE session_id = ?", [req.sessionId]);
    res.clearCookie("mindwell", cookie).json({ message: "Signed out." });
  } catch (error) {
    next(error);
  }
});
module.exports = router;
