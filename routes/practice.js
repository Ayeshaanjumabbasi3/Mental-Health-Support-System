"use strict";
const express = require("express");
const keys = ["situation", "thought", "support", "counter", "balance"];
const validScore = (n) => n == null || (Number.isInteger(n) && n >= 0 && n <= 10);
const validText = (s, length) => typeof s === "string" && s.length <= length && !!s.trim();
const validId = (s) => typeof s === "string" && /^[1-9]\d{0,9}$/.test(s) && Number(s) <= 2147483647;

function parseSession(body) {
  if (!body || !["ground", "reflect", "plan"].includes(body.kind)) return null;
  const { kind, before = null, after = null, step = null, notes = null } = body;
  if (!validScore(before) || !validScore(after)) return null;
  if ((step !== null || kind === "plan") && !validText(step, 240)) return null;
  let reflection = null;
  if (kind === "reflect") {
    if (!keys.every((k) => validText(notes?.[k], 600))) return null;
    reflection = JSON.stringify(Object.fromEntries(keys.map((k) => [k, notes[k].trim()])));
  } else if (notes !== null) return null;
  return [kind, before, after, reflection, step?.trim() ?? null];
}

function practiceRouter(db) {
  const router = express.Router();
  // Authentication is required at the mount point, including for reads.
  const handle = (fn) => (req, res, next) => fn(req, res, req.user.user_id).catch(next);
  const invalid = (res) =>
    res.status(400).json({ message: "Check the exercise fields and try again." });
  const missing = (res) =>
    res.status(404).json({ message: "Entry unavailable. Refresh your history." });

  router.post(
    "/",
    handle(async (req, res, owner) => {
      const values = parseSession(req.body);
      if (!values) return invalid(res);
      const [result] = await db.execute(
        "INSERT INTO PracticeEntry (user_id,kind,before_score,after_score,reflection,next_step) VALUES (?,?,?,?,?,?)",
        [owner, ...values],
      );
      res.status(201).json({ id: result.insertId });
    }),
  );
  router.get(
    "/",
    handle(async (req, res, owner) => {
      const { cursor } = req.query;
      if (cursor !== undefined && !validId(cursor)) return invalid(res);
      const [rows] = await db.execute(
        "SELECT id,kind,before_score,after_score,reflection,next_step,done,created_at FROM PracticeEntry WHERE user_id=?" +
          (cursor ? " AND id<?" : "") +
          " ORDER BY id DESC LIMIT 51",
        cursor ? [owner, Number(cursor)] : [owner],
      );
      const more = rows.length > 50;
      const items = rows
        .slice(0, 50)
        .map(({ reflection, done, ...item }) => ({
          ...item,
          done: !!done,
          notes: reflection ? JSON.parse(reflection) : null,
        }));
      res.json({ items, cursor: more ? items.at(-1).id : null });
    }),
  );
  router.patch(
    "/:id",
    handle(async (req, res, owner) => {
      if (!validId(req.params.id) || typeof req.body?.done !== "boolean") return invalid(res);
      const [result] = await db.execute(
        "UPDATE PracticeEntry SET done=? WHERE user_id=? AND id=? AND next_step IS NOT NULL",
        [Number(req.body.done), owner, Number(req.params.id)],
      );
      if (!result.affectedRows) return missing(res);
      res.json({ done: req.body.done });
    }),
  );
  router.delete(
    "/:id",
    handle(async (req, res, owner) => {
      if (!validId(req.params.id)) return invalid(res);
      const [result] = await db.execute("DELETE FROM PracticeEntry WHERE user_id=? AND id=?", [
        owner,
        Number(req.params.id),
      ]);
      if (!result.affectedRows) return missing(res);
      res.json({ removed: true });
    }),
  );
  return router;
}
module.exports = { practiceRouter, parseSession };
