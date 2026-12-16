const { test, before, after } = require("node:test");
const assert = require("node:assert/strict");
const { randomUUID, randomBytes } = require("node:crypto");
const integration = process.env.MINDWELL_TEST_DB === "mindwell_test";
process.env.JWT_SECRET = randomBytes(40).toString("hex");
process.env.DB_NAME = "mindwell_test";
process.env.STAFF_USER_IDS = "";
process.env.MAIL_USER = "";
const db = require("../config/db");
const app = require("../server");
let server, origin;
const key = randomUUID();
const account = (i) => ({ name: "Demo", email: key + i + "@example.test", password: "Sample-" + key });
before(async () => {
  server = app.listen(0, "127.0.0.1");
  await new Promise((resolve) => server.once("listening", resolve));
  origin = "http://127.0.0.1:" + server.address().port;
});
after(async () => {
  if (integration) {
    const emails = [account(1).email, account(2).email];
    for (const table of ["MentalMoodEntry", "MentalAssessment"])
      await db.execute("DELETE FROM " + table + " WHERE user_email IN (?,?)", emails);
    await db.execute("DELETE FROM `User` WHERE email IN (?,?)", emails);
  }
  await db.end();
  server.close();
});
async function call(url, status, data, token, method = data ? "POST" : "GET") {
  const res = await fetch(origin + url, {
    method,
    redirect: "manual",
    body: JSON.stringify(data),
    headers: {
      "Content-Type": "application/json",
      ...(token ? { Authorization: "Bearer " + token } : {}),
    },
  });
  assert.equal(res.status, status, method + " " + url);
  return res.headers.get("content-type")?.includes("json") ? res.json() : res;
}
test("public entry points load", async () => {
  await call("/", 200);
  await call("/registration", 200);
});
test("only intended files are public", async () => {
  for (const url of ["/.env", "/server.js", "/html/hub.html", "/js/registration.js"])
    await call(url, 404);
});
test("unauthenticated visitors cannot open member pages or data", async () => {
  for (const url of ["/adminDashboard", "/mental/mood", "/contactUs", "/dashboard"])
    await call(url, 302);
  await call("/api/mental/mood", 401);
  await call("/api/mental/assessments/latest", 401, undefined, "expired");
});
test("self-registration rejects staff roles and malformed data", async () => {
  for (const role_name of ["Admin", "Therapist", {}, null])
    await call("/api/signup", 400, { ...account(1), role_name });
  await call("/api/signup", 400, { ...account(1), email: "invalid" });
  await call("/api/signup", 400, { ...account(1), password: "short" });
});
test("non-JSON writes are rejected", async () => {
  const res = await fetch(origin + "/api/login", { method: "POST", body: "bad request" });
  assert.equal(res.status, 415);
});
test("account lifecycle and isolation", { skip: !integration }, async (t) => {
  const tokens = [];
  for (const i of [1, 2]) {
    await call("/api/signup", 201, account(i));
    const result = await call("/api/login", 200, account(i));
    assert.equal(result.role, "User");
    tokens.push(result.token);
  }
  const [a, b] = tokens;
  const me = await call("/api/me", 200, undefined, a);
  await t.test("duplicate signup, incorrect password and access control", async () => {
    await call("/api/signup", 409, account(1));
    await call("/api/login", 401, { ...account(1), password: "wrong" });
    await call("/adminDashboard", 302, undefined, a);
    for (const url of ["mood", "assessments/latest"])
      await call("/api/mental/" + url + "?all=true", 403, undefined, a);
    await call("/api/contact", 503, { message: "test" }, a);
  });
  await t.test("zero belongs to its author, invalid moods fail", async () => {
    const url = "/api/mental/mood";
    for (const mood_score of [-1, 11, "0", 2.5]) await call(url, 400, { mood: "Calm", mood_score }, a);
    await call(url, 201, { mood: "Calm", mood_score: 0, note: "Example" }, a);
    const [row] = await call(url, 200, undefined, a);
    assert.equal(row.mood_score, 0);
    assert.equal(row.user_email, me.email);
    assert.deepEqual(await call(url, 200, undefined, b), []);
  });
  await t.test("screenings require nine bounded integers, latest wins", async () => {
    const url = "/api/mental/assessments";
    for (const answers of [[], [1], Array(9).fill("1"), Array(9).fill(4), Array(9).fill(-1)])
      await call(url, 400, { answers }, a);
    for (const [score, level] of [
      [0, "minimal"],
      [5, "mild"],
      [10, "moderate"],
      [15, "moderately severe"],
      [20, "severe"],
      [27, "severe"],
    ]) {
      const answers = Array.from({ length: 9 }, (_, i) => Math.min(3, Math.max(0, score - i * 3)));
      const result = await call(url, 201, { answers }, a);
      assert.equal(result.score, score);
      assert.equal(result.severity, level);
    }
    assert.equal((await call(url + "/latest", 200, undefined, a))[0].score, 27);
    assert.deepEqual(await call(url + "/latest", 200, undefined, b), []);
  });
  await t.test("journal deletion is owner-only", async () => {
    const url = "/api/mental/journal";
    const r = await call(url, 201, { body: "Sample" }, a);
    assert.deepEqual(await call(url, 200, undefined, b), []);
    await call(url + "/" + r.id, 404, {}, b, "DELETE");
    await call(url + "/" + r.id, 200, {}, a, "DELETE");
  });
  await t.test("goal updates are idempotent and day-specific", async () => {
    const url = "/api/mental/goals",
      day = "2026-01-01";
    for (let i = 0; i < 2; i++) await call(url, 200, { day, goal: 0, done: true }, a, "PUT");
    assert.deepEqual(await call(url + "?day=" + day, 200, undefined, a), [0]);
    assert.deepEqual(await call(url + "?day=2026-01-02", 200, undefined, a), []);
    assert.deepEqual(await call(url + "?day=" + day, 200, undefined, b), []);
    await call(url, 400, { day: "2026-02-30", goal: 0, done: true }, a, "PUT");
  });
  await t.test("staff need both a role and approval, checked on each request", async () => {
    await db.execute("INSERT INTO UserRole SELECT ?,role_id FROM `Role` WHERE role_name='Therapist'", [
      me.user_id,
    ]);
    await call("/api/mental/mood?all=true", 403, undefined, a);
    process.env.STAFF_USER_IDS = String(me.user_id);
    await call("/api/mental/mood?all=true", 200, undefined, a);
    await call("/adminDashboard", 200, undefined, a);
    process.env.STAFF_USER_IDS = "";
    await call("/api/mental/mood?all=true", 403, undefined, a);
  });
  await t.test("logout revokes bearer and cookie sessions", async () => {
    await call("/api/logout", 200, {}, a);
    await call("/api/me", 401, undefined, a);
    await call("/api/logout", 200, {}, b);
  });
});
