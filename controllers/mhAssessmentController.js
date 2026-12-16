const db = require("../config/db");

function severityFromScore(score) {
  if (score <= 4) return "minimal";
  if (score <= 9) return "mild";
  if (score <= 14) return "moderate";
  if (score <= 19) return "moderately severe";
  return "severe";
}

exports.submitAssessment = async (req, res, next) => {
  const { answers, assessment_type = "PHQ-9" } = req.body;
  if (
    assessment_type !== "PHQ-9" ||
    !Array.isArray(answers) ||
    answers.length !== 9 ||
    !answers.every((n) => Number.isInteger(n) && n >= 0 && n <= 3)
  ) {
    return res.status(400).json({ message: "Answer all nine questions with values from 0 to 3." });
  }
  const score = answers.reduce((sum, n) => sum + n, 0);
  const severity = severityFromScore(score);
  try {
    const [result] = await db.execute(
      "INSERT INTO MentalAssessment (user_id,user_email,assessment_type,score,severity,answers_json) VALUES (?,?,?,?,?,?)",
      [req.user.user_id, req.user.email, assessment_type, score, severity, JSON.stringify(answers)],
    );
    res.status(201).json({ id: result.insertId, score, severity });
  } catch (error) {
    next(error);
  }
};

exports.getLatest = async (req, res, next) => {
  const all = req.query.all === "true" && req.query.mine !== "true";
  if (all && req.user.role === "User") return res.status(403).json({ message: "Staff only." });
  try {
    const [rows] = await db.execute(
      "SELECT id,user_email,assessment_type,score,severity,created_at FROM MentalAssessment " +
        (all
          ? "ORDER BY created_at DESC, id DESC LIMIT 50"
          : "WHERE user_id = ? ORDER BY created_at DESC, id DESC LIMIT 1"),
      all ? [] : [req.user.user_id],
    );
    res.json(rows);
  } catch (error) {
    next(error);
  }
};
