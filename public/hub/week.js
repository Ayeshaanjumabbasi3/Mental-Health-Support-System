"use strict";

// Use calendar dates so that clock changes do not move an entry into another day.
function moodWeek(rows, now = new Date()) {
  const localDay = date => new Date(date.getFullYear(), date.getMonth(), date.getDate()).getTime();
  const days = Array.from({ length: 7 }, (_, index) => {
    const date = new Date(now.getFullYear(), now.getMonth(), now.getDate() + index - 6);
    return { date, count: 0, scored: 0, total: 0 };
  });
  for (const row of rows) {
    const key = localDay(new Date(row.created_at));
    const day = days.find(d => d.date.getTime() === key);
    if (!day) continue;
    day.count++;
    if (Number.isInteger(row.mood_score)) {
      day.scored++;
      day.total += row.mood_score;
    }
  }
  return days.map(({date, count, scored, total}) => ({
    date, count, scored, average: scored ? Number((total / scored).toFixed(1)) : null,
  }));
}

if (typeof module !== "undefined") module.exports = moodWeek;
