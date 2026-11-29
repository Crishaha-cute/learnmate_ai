export type ClassroomStatus = "active" | "archived";

export interface TeacherClassroom {
  id: number;
  teacher_id: number;
  name: string;
  subject: string;
  section: string | null;
  description: string | null;
  join_code: string;
  join_code_enabled: boolean;
  status: ClassroomStatus;
  archived_at: string | null;
  created_at: string | null;
  students_count: number;
  assignments_count: number;
}

export interface ClassroomStudent {
  id: number;
  name: string;
  email: string;
  enrolled_at: string | null;
}

export interface ClassroomAssignmentSummary {
  id: number;
  title: string;
  type: string;
  status: string;
  due_at: string | null;
}

export interface ClassroomDetailPayload {
  classroom: TeacherClassroom;
  students: ClassroomStudent[];
  assignments: ClassroomAssignmentSummary[];
}

export interface ClassroomFormInput {
  name: string;
  subject: string;
  section: string | null;
  description: string | null;
}
