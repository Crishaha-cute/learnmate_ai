import test from "node:test";
import assert from "node:assert/strict";
import { activitySummary, buildHeatmapWeeks } from "../src/services/activityHeatmap.ts";

test("year view contains exactly 365 unique dates in 53 Monday-first weeks", () => {
  const weeks = buildHeatmapWeeks("2025-11-08", "2026-11-07", []);
  const cells = weeks.flatMap(week => week.cells).filter(Boolean);
  assert.equal(weeks.length, 53);
  assert.equal(cells.length, 365);
  assert.equal(new Set(cells.map(cell => cell.key)).size, 365);
  assert.equal(cells[0].key, "2025-11-08");
  assert.equal(cells.at(-1).key, "2026-11-07");
  weeks.forEach(week => week.cells.forEach((cell, row) => {
    if (cell) assert.equal(cell.dateValue.getUTCDay(), (row + 1) % 7);
  }));
  assert.equal(weeks[0].cells.slice(0, 5).every(cell => cell === null), true);
  assert.equal(weeks.at(-1).cells[6], null);
});

test("month labels line up with the week containing each month boundary", () => {
  const weeks = buildHeatmapWeeks("2025-11-08", "2026-11-07", []);
  assert.equal(weeks[0].monthLabel, "Nov");
  const january = weeks.find(week => week.cells.some(cell => cell?.key === "2026-01-01"));
  assert.equal(january.monthLabel, "Jan");
  const march = weeks.find(week => week.cells.some(cell => cell?.key === "2026-03-01"));
  assert.equal(march.monthLabel, "Mar");
});

test("leap day and date-only alignment are preserved across browser timezones", () => {
  process.env.TZ = "Pacific/Honolulu";
  const weeks = buildHeatmapWeeks("2023-03-02", "2024-02-29", []);
  const cells = weeks.flatMap(week => week.cells).filter(Boolean);
  assert.equal(cells.length, 365);
  assert.equal(cells.at(-1).key, "2024-02-29");
  assert.equal(weeks.at(-1).cells[3].key, "2024-02-29");
  assert.equal(weeks.at(-1).cells.slice(4).every(cell => cell === null), true);
});

test("activity counts and intensity come from the API without client-generated activity", () => {
  const activity = { date: "2026-11-07", total_activities: 6, intensity: 3, quizzes: 1, flashcard_reviews: 3, daily_tasks: 1, study_sessions: 1 };
  const cells = buildHeatmapWeeks("2026-11-06", "2026-11-07", [activity]).flatMap(week => week.cells).filter(Boolean);
  assert.equal(cells[0].total_activities, 0);
  assert.equal(cells[0].intensity, 0);
  assert.equal(cells[1].total_activities, 6);
  assert.equal(cells[1].intensity, 3);
  assert.equal(activitySummary(cells[0]), "No learning activity");
  assert.match(activitySummary(cells[1]), /1 quiz · 3 flashcard reviews · 1 daily task · 1 study session/);
});
