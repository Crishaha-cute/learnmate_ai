export interface PerformanceSummary {
  students_attempted: number;
  total_attempts: number;
  completed_attempts: number;
  average_score: number | null;
  completion_rate: number | null;
  highest_score: number | null;
  lowest_score: number | null;
  total_enrolled_students?: number;
  not_attempted_count?: number;
}

export interface ScoreBucket {
  label: string;
  count: number;
}

export interface PerformanceTrendPoint {
  date: string;
  attempts: number;
  average_score: number;
}

export interface MaterialPerformanceRow {
  material_id: number;
  title: string;
  file_type: string;
  classroom_id: number;
  classroom_name: string;
  students_count: number;
  total_attempts: number;
  completed_attempts: number;
  average_score: number | null;
  completion_rate: number | null;
}

export interface StudentPerformanceRow {
  id: number;
  name: string;
  email: string;
  rank?: number | null;
  attempts_count: number;
  completed_count: number;
  average_score: number | null;
  highest_score: number | null;
  total_correct_answers?: number;
  total_answered_questions?: number;
  accuracy_rate?: number | null;
  last_activity_at: string | null;
}

export interface MissedTopicItem {
  prompt: string;
  material_id: number | null;
  material_title: string;
  miss_count: number;
  attempt_count: number;
  miss_rate: number;
}

export interface PerformanceOverviewPayload {
  summary: PerformanceSummary;
  score_distribution: ScoreBucket[];
  trend: PerformanceTrendPoint[];
  classroom_comparison?: {
    classroom_id: number;
    classroom_name: string;
    average_score: number;
    completion_rate: number;
    attempts_count: number;
  }[];
  answer_breakdown?: { correct: number; incorrect: number };
  leaderboard?: StudentPerformanceRow[];
  materials: MaterialPerformanceRow[];
  students: StudentPerformanceRow[];
  not_attempted_students: { id: number; name: string; email: string }[];
  missed_topics: MissedTopicItem[];
  filters: {
    classrooms: { id: number; name: string; subject: string | null }[];
    materials: { id: number; title: string; classroom_id: number }[];
    students: { id: number; name: string }[];
  };
}

export interface MaterialPerformanceDetailPayload {
  material: {
    id: number;
    title: string;
    file_type: string;
    classroom_id: number;
    classroom_name: string;
    created_at: string | null;
  };
  summary: PerformanceSummary;
  missed_topics: MissedTopicItem[];
  attempts: {
    session_id: string;
    student_id: number;
    student_name: string;
    student_email: string;
    quiz_title: string;
    difficulty: string;
    score: number | null;
    total: number | null;
    percentage: number | null;
    completed: boolean;
    attempted_at: string | null;
  }[];
}

export interface StudentQuizQuestionBreakdown {
  prompt: string;
  correct: boolean;
  student_answer: string;
  expected: string[];
  explanation: string;
}

export interface StudentPerformanceDetailPayload {
  student: {
    id: number;
    name: string;
    email: string;
    classrooms: { id: number; name: string }[];
  };
  summary: PerformanceSummary;
  score_progression?: { date: string; quiz_title: string; percentage: number }[];
  score_distribution?: ScoreBucket[];
  answer_breakdown?: { correct: number; incorrect: number };
  activity_over_time?: { date: string; attempts: number }[];
  topics_to_improve: MissedTopicItem[];
  history: {
    session_id: string;
    quiz_title: string;
    difficulty: string;
    classroom_id: number | null;
    classroom_name: string | null;
    material_id: number | null;
    material_title: string | null;
    score: number | null;
    total: number | null;
    percentage: number | null;
    completed: boolean;
    attempted_at: string | null;
    questions: StudentQuizQuestionBreakdown[];
  }[];
}
