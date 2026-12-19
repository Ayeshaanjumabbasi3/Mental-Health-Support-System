"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const { parseSession, practiceRouter } = require("../routes/practice");
const notes = {
  situation: "Quiz tomorrow",
  thought: "I'll forget it all",
  support: "I missed one",
  counter: "I got two right",
  balance: "I can review one question",
};

test("practice validates both ratings, preserves zero and limits retained text", () => {
  assert.deepEqual(parseSession({ kind: "ground", before: 0, after: 10 }), [
    "ground",
    0,
    10,
    null,
    null,
  ]);
  assert.deepEqual(parseSession({ kind: "plan", step: "  review  " }), [
    "plan",
    null,
    null,
    null,
    "review",
  ]);
  assert.deepEqual(
    JSON.parse(parseSession({ kind: "reflect", notes: { ...notes, extra: "ignored" } })[3]),
    notes,
  );
  for (const value of [
    null,
    {},
    { kind: "x" },
    { kind: "plan" },
    { kind: "plan", step: " " },
    { kind: "plan", step: "x".repeat(241) },
    { kind: "ground", notes },
    { kind: "ground", before: -1 },
    { kind: "ground", after: 11 },
    { kind: "ground", after: 1.5 },
    { kind: "ground", before: "8" },
    { kind: "reflect", notes: { ...notes, balance: " " } },
    { kind: "reflect", notes: { ...notes, support: "x".repeat(601) } },
  ])
    assert.equal(parseSession(value), null);
});

test(
  "sessions, steps and deletes stay with their owner",
  { skip: process.env.MINDWELL_TEST_DB !== "mindwell_test" },
  async (t) => {
    const db = require("mysql2/promise").createPool({
      host: process.env.DB_HOST || "127.0.0.1",
      port: Number(process.env.DB_PORT || 3306),
      user: process.env.DB_USER,
      password: process.env.DB_PASSWORD,
      database: "mindwell_test",
    });
    const app = require("express")();
    const owners = [];
    const server = app.listen(0, "127.0.0.1");
    t.after(async () => {
      server.close();
      try {
        for (const id of owners) await db.execute("DELETE FROM `User` WHERE user_id=?", [id]);
      } finally {
        await db.end();
      }
    });
    for (let i = 0; i < 2; i++) {
      const [r] = await db.execute(
        "INSERT INTO `User` (username,email,password) VALUES ('Fiction',?,'unused')",
        [crypto.randomUUID() + "@example.invalid"],
      );
      owners.push(r.insertId);
    }
    app.use(require("express").json());
    // Stand in for the authenticated principal in this isolated router test.
    app.use(
      "/:owner",
      (req, res, next) => {
        req.user = { user_id: owners[req.params.owner] };
        next();
      },
      practiceRouter(db),
    );
    const request = async (owner, path = "", method = "GET", body, status = 200) => {
      const r = await fetch("http://127.0.0.1:" + server.address().port + "/" + owner + path, {
        method,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      });
      assert.equal(r.status, status);
      return r.json();
    };
    const { id } = await request(
      0,
      "",
      "POST",
      { kind: "reflect", notes, before: 9, after: 0, step: "Revise", user_id: owners[1] },
      201,
    );
    await request(0, "", "POST", {kind:"reflect", notes:{...notes, counter:""}}, 400);
    await request(0, "", "POST", {kind:"ground", after:-1}, 400);
    await request(0, "/0", "DELETE", {}, 400);
    const page = await request(0);
    assert.deepEqual(page.items[0].notes, notes);
    assert.equal(page.items[0].after_score, 0);
    assert.deepEqual((await request(1)).items, []);
    await request(1, "/" + id, "PATCH", { done: true }, 404);
    await request(1, "/" + id, "DELETE", {}, 404);
    assert.equal((await request(0)).items[0].done, false);
    await request(0, "/" + id, "PATCH", { done: "yes" }, 400);
    await request(0, "/" + id, "PATCH", { done: true });
    assert.equal((await request(0)).items[0].done, true);
    await request(0, "/" + id, "PATCH", { done: false });
    await request(0, "?cursor=0", "GET", undefined, 400);
    const { id: second } = await request(0, "", "POST", { kind: "ground" }, 201);
    await request(0, "/" + second, "PATCH", { done: true }, 404);
    assert.equal((await request(0, "?cursor=" + second)).items[0].id, id);
    await request(0, "/" + id, "DELETE", {});
    assert.equal((await request(0)).items.length, 1);
    const values = Array.from({ length: 50 }, () => [owners[0], "ground"]);
    await db.query("INSERT INTO PracticeEntry (user_id,kind) VALUES ?", [values]);
    const first = await request(0);
    assert.equal(first.items.length, 50);
    assert.equal(first.cursor, first.items.at(-1).id);
    const last = await request(0, "?cursor=" + first.cursor);
    assert.deepEqual(last.items.map(row => row.id), [second]);
    assert.equal(last.cursor, null);
    assert.deepEqual((await request(1, "?cursor=" + first.cursor)).items, []);
  },
);
