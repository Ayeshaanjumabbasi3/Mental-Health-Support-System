const db = require("../config/db");

exports.createMood = async (req, res, next) => {
  const { mood, mood_score = null, note = "" } = req.body;
  if (
    !["Happy", "Calm", "Stressed", "Sad", "Angry"].includes(mood) ||
    (mood_score !== null && (!Number.isInteger(mood_score) || mood_score < 0 || mood_score > 10)) ||
    typeof note !== "string" ||
    note.length > 2000
  ) {
    return res.status(400).json({ message: "Check your mood, score (0–10) and note." });
  }
  try {
    const [result] = await db.execute(
      "INSERT INTO MentalMoodEntry (user_id,user_email,mood,mood_score,note) VALUES (?,?,?,?,?)",
      [req.user.user_id, req.user.email, mood, mood_score, note.trim() || null],
    );
    res.status(201).json({ message: "Mood saved.", id: result.insertId });
  } catch (error) {
    next(error);
  }
};

exports.listMood = async (req, res, next) => {
  const all = req.query.all === "true" && req.query.mine !== "true";
  if (all && req.user.role === "User") return res.status(403).json({ message: "Staff only." });
  try {
    const [rows] = await db.execute(
      "SELECT id,mood,mood_score,note,created_at,user_email FROM MentalMoodEntry " +
        (all ? "" : "WHERE user_id = ? ") +
        "ORDER BY created_at DESC, id DESC LIMIT 100",
      all ? [] : [req.user.user_id],
    );
    res.json(rows);
  } catch (error) {
    next(error);
  }
};
