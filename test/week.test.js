const test = require("node:test");
const assert = require("node:assert/strict");
const week = require("../public/hub/week");

test("local calendar crosses a year and excludes future and older days", () => {
  const day = new Date(2026, 0, 3, 10);
  const entries = [-4, -3, 0, 3, 4].map(n => ({created_at: new Date(2026, 0, n, 20)}));
  const days = week(entries, day);
  assert.equal(days.length, 7);
  assert.deepEqual(days.map(d => d.count), [1,0,0,1,0,0,1]);
  assert.equal(days[0].date.getFullYear(), 2025);
});

test("zero counts toward the mean while unscored check-ins count toward participation", () => {
  const today = new Date(2026, 3, 22);
  const rows = [0, 5, 6, null].map(mood_score => ({mood_score, created_at: today}));
  const days = week(rows, today);
  assert.equal(days[6].count, 4);
  assert.equal(days[6].average, 3.7);
  assert.equal(days[5].average, null);
  assert.equal(week(rows.slice(-1), today)[6].average, null);
});
