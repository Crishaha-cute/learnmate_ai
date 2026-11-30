export type TeacherQuizQuestionType = "multiple_choice" | "multiple_answer" | "true_false";
export type TeacherQuizDifficulty = "easy" | "medium" | "hard" | "mixed";
export type TeacherQuizStatus = "draft" | "active" | "closed";

export interface TeacherQuizQuestion {
  type: TeacherQuizQuestionType;
  prompt: string;
  options: string[];
  answers: string[];
  explanation: string;
}

export interface TeacherQuizSummary {
  id: number;
  title: string;
  classroom_id: number;
  classroom_name: string;
  classroom_material_id: number | null;
  material_title: string;
  status: TeacherQuizStatus;
  difficulty: TeacherQuizDifficulty;
  question_types: TeacherQuizQuestionType[];
  question_count: number;
  time_limit_minutes: number | null;
  allowed_attempts: number;
  shuffle_questions: boolean;
  shuffle_choices: boolean;
  starts_at: string | null;
  due_at: string | null;
  published_at: string | null;
  closed_at: string | null;
  students_count: number;
  attempts_count: number;
  completed_count: number;
  created_at: string | null;
}

export interface TeacherQuizDetailPayload {
  quiz: TeacherQuizSummary & {
    instructions: string | null;
    questions: TeacherQuizQuestion[];
  };
  performance: {
    total_assigned_students: number;
    students_completed: number;
    students_not_attempted: number;
    total_attempts: number;
    average_score: number | null;
    highest_score: number | null;
    lowest_score: number | null;
    completion_rate: number | null;
  };
  analytics?: {
    question_accuracy: {
      index: number;
      label: string;
      prompt: string;
      type: string;
      correct_count: number;
      incorrect_count: number;
      attempt_count: number;
      accuracy_rate: number | null;
    }[];
    most_missed: {
      index: number;
      label: string;
      prompt: string;
      incorrect_count: number;
      attempt_count: number;
      accuracy_rate: number | null;
    }[];
    answer_breakdown: { correct: number; incorrect: number };
    score_distribution: { label: string; count: number }[];
    submission_trend: { date: string; submissions: number; completed: number }[];
  };
  student_results: {
    session_id: string;
    student_id: number;
    student_name: string;
    student_email: string;
    score: number | null;
    total: number | null;
    percentage: number | null;
    completed: boolean;
    submitted_at: string | null;
  }[];
}

export type StudentAssignedQuizStatus = "upcoming" | "available" | "in_progress" | "completed" | "overdue";

export interface StudentAssignedQuiz {
  id: number;
  title: string;
  instructions: string | null;
  classroom_id: number;
  classroom_name: string;
  teacher_name: string;
  material_title: string;
  question_count: number;
  difficulty: TeacherQuizDifficulty;
  question_types: TeacherQuizQuestionType[];
  time_limit_minutes: number | null;
  allowed_attempts: number;
  attempts_used: number;
  in_progress_session_id: string | null;
  latest_session_id: string | null;
  best_percentage: number | null;
  starts_at: string | null;
  due_at: string | null;
  student_status: StudentAssignedQuizStatus;
}

export interface StudentQuizSession {
  id: string;
  assignment_id: number;
  title: string;
  instructions: string | null;
  classroom_name: string;
  material_title: string;
  time_limit_minutes: number | null;
  remaining_seconds: number | null;
  due_at: string | null;
  questions: {
    index: number;
    type: TeacherQuizQuestionType;
    prompt: string;
    options: string[];
  }[];
  answers: Record<string, string | string[]>;
  completed_at: string | null;
  result: {
    score: number;
    total: number;
    questions: {
      correct: boolean;
      answer: string;
      expected: string[];
      explanation: string;
    }[];
  } | null;
}
