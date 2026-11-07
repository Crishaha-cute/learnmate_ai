import type { ActivityDay } from "../types/progress";

export interface HeatmapCell extends ActivityDay { key: string; dateValue: Date }
export interface HeatmapWeek { key: string; cells: Array<HeatmapCell | null>; monthLabel: string }
export const calendarDate = (key: string) => new Date(`${key}T00:00:00Z`);
export const calendarDateKey = (date: Date) => date.toISOString().slice(0, 10);
export const calendarDateLabel = (key: string) => new Intl.DateTimeFormat(undefined, { weekday: "long", month: "long", day: "numeric", year: "numeric", timeZone: "UTC" }).format(calendarDate(key));

// Date-only values are laid out in UTC to keep the server's calendar dates intact in every browser timezone.
export function buildHeatmapWeeks(startKey: string, endKey: string, days: ActivityDay[]): HeatmapWeek[] {
  const start = calendarDate(startKey), end = calendarDate(endKey);
  if (!Number.isFinite(start.getTime()) || !Number.isFinite(end.getTime()) || start > end) return [];
  const firstMonday = new Date(start);
  firstMonday.setUTCDate(firstMonday.getUTCDate() - (firstMonday.getUTCDay() + 6) % 7);
  const byKey = new Map(days.map(day => [day.date, day]));
  const weeks: HeatmapWeek[] = [];
  for (const monday = firstMonday; monday <= end; monday.setUTCDate(monday.getUTCDate() + 7)) {
    const cells = Array.from({ length: 7 }, (_, row) => {
      const date = new Date(monday); date.setUTCDate(date.getUTCDate() + row);
      if (date < start || date > end) return null;
      const key = calendarDateKey(date);
      const day = byKey.get(key) ?? { date: key, total_activities: 0, intensity: 0, quizzes: 0, flashcard_reviews: 0, daily_tasks: 0, study_sessions: 0 };
      return { ...day, key, dateValue: date };
    });
    const monthStart = cells.find(cell => cell?.dateValue.getUTCDate() === 1);
    const labelCell = monthStart ?? (weeks.length === 0 ? cells.find(Boolean) : null);
    weeks.push({ key: calendarDateKey(monday), cells, monthLabel: labelCell ? new Intl.DateTimeFormat(undefined, { month: "short", timeZone: "UTC" }).format(labelCell.dateValue) : "" });
  }
  return weeks;
}

export function activitySummary(day: ActivityDay | null): string {
  if (!day?.total_activities) return "No learning activity";
  const count = (value: number, singular: string, plural = `${singular}s`) => `${value} ${value === 1 ? singular : plural}`;
  return [count(day.total_activities, "activity", "activities"), count(day.quizzes, "quiz", "quizzes"), count(day.flashcard_reviews, "flashcard review"), count(day.daily_tasks, "daily task"), count(day.study_sessions, "study session")].join(" · ");
}
