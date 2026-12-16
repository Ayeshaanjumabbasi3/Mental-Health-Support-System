const router = require("express").Router();
const db = require("../config/db");
router.use(require("../middleware/jwtAuth"));

router.get("/journal", async (req, res, next) => {
  try {
    const [rows] = await db.execute(
      "SELECT id,body,created_at FROM JournalEntry WHERE user_id=? ORDER BY id DESC LIMIT 100",
      [req.user.user_id],
    );
    res.json(rows);
  } catch (e) {
    next(e);
  }
});
router.post("/journal", async (req, res, next) => {
  const { body } = req.body;
  if (typeof body !== "string" || !body.trim() || body.length > 5000)
    return res.status(400).json({ message: "Write between 1 and 5,000 characters." });
  try {
    const [row] = await db.execute("INSERT INTO JournalEntry (user_id,body) VALUES (?,?)", [
      req.user.user_id,
      body.trim(),
    ]);
    res.status(201).json({ id: row.insertId });
  } catch (e) {
    next(e);
  }
});
router.delete("/journal/:id", async (req, res, next) => {
  if (!/^[1-9]\d{0,9}$/.test(req.params.id)) return res.sendStatus(400);
  try {
    const [result] = await db.execute("DELETE FROM JournalEntry WHERE user_id=? AND id=?", [
      req.user.user_id,
      req.params.id,
    ]);
    res.status(result.affectedRows ? 200 : 404).json({ removed: Boolean(result.affectedRows) });
  } catch (e) {
    next(e);
  }
});

function validDay(day) {
  return (
    typeof day === "string" &&
    /^20\d\d-\d\d-\d\d$/.test(day) &&
    Number.isFinite(Date.parse(day)) &&
    new Date(day).toISOString().startsWith(day)
  );
}
router.get("/goals", async (req, res, next) => {
  if (!validDay(req.query.day)) return res.status(400).json({ message: "Use a valid day." });
  try {
    const [rows] = await db.execute("SELECT goal_id FROM DailyGoal WHERE user_id=? AND day_key=?", [
      req.user.user_id,
      req.query.day,
    ]);
    res.json(rows.map((r) => r.goal_id));
  } catch (e) {
    next(e);
  }
});
router.put("/goals", async (req, res, next) => {
  const { day, goal, done } = req.body;
  if (!validDay(day) || !Number.isInteger(goal) || goal < 0 || goal > 7 || typeof done !== "boolean")
    return res.status(400).json({ message: "Check the goal and date." });
  try {
    await db.execute(
      done
        ? "INSERT INTO DailyGoal VALUES (?,?,?) ON DUPLICATE KEY UPDATE goal_id = goal_id"
        : "DELETE FROM DailyGoal WHERE user_id=? AND day_key=? AND goal_id=?",
      [req.user.user_id, day, goal],
    );
    res.json({ done });
  } catch (e) {
    next(e);
  }
});
module.exports = router;
