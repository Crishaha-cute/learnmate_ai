export interface StudentClassroomSummary {
  id: number;
  name: string;
  subject: string | null;
  section: string | null;
  teacher_name: string;
  enrolled_at: string | null;
}

export interface StudentClassroomDetailPayload {
  classroom: StudentClassroomSummary & {
    description: string | null;
    materials_count: number;
    quizzes_count: number;
    classmates_count: number;
  };
  recent_materials: {
    id: number;
    title: string;
    file_type: string;
    file_size: number;
    created_at: string | null;
  }[];
  upcoming_quizzes: {
    id: number;
    title: string;
    question_count: number;
    difficulty: string;
    starts_at: string | null;
    due_at: string | null;
  }[];
}

export interface StudentClassmate {
  id: number;
  name: string;
  is_self: boolean;
}

export interface StudentClassroomLeaderboardEntry {
  id: number;
  name: string;
  is_self: boolean;
  rank: number | null;
  completed_count: number;
  total_correct_answers: number;
  total_answered_questions: number;
  accuracy_rate: number | null;
  average_score: number | null;
}
