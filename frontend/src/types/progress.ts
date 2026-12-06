export interface ActivityDay {
  date: string;
  total_activities: number;
  intensity: number;
  quizzes: number;
  flashcard_reviews: number;
  daily_tasks: number;
  study_sessions: number;
}
export interface AchievementRecord {
  key: string;
  title: string;
  description: string;
  progress: number;
  goal: number;
  unlocked: boolean;
  unlocked_at: string | null;
}
export interface ActivityCalendarData {
  timezone: string;
  start_date: string;
  end_date: string;
  total_active_days: number;
  current_streak: number;
  longest_streak: number;
  seven_day_streak_date: string | null;
  total_study_seconds?: number;
  achievements?: AchievementRecord[];
  intensity_thresholds: number[];
  days: ActivityDay[];
}
export interface LearningSession {
  id: string;
  title: string;
  activity_type: "flashcard_review" | "study_session" | "quiz";
  started_at: string;
  revealed_at: string | null;
  completed_at: string | null;
  minimum_seconds: number;
  result: { answer: number; correct: boolean; score: number; total: number; explanation: string } | null;
}
export interface PracticeQuiz extends LearningSession { question: string; options: string[] }
