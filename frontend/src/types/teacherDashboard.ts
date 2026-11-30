export interface TeacherDashboardStats {
  total_classrooms: number;
  total_students: number;
  active_assignments: number;
  pending_submissions: number;
}

export interface TeacherClassroomSummary {
  id: number;
  name: string;
  subject: string | null;
  section: string | null;
  join_code: string;
  students_count: number;
  created_at: string | null;
}

export interface TeacherDeadlineItem {
  id: number;
  title: string;
  type: string;
  classroom_id: number;
  classroom_name: string;
  due_at: string | null;
  is_overdue: boolean;
  is_due_soon: boolean;
  submissions_count: number;
  pending_submissions_count: number;
  students_count: number;
}

export interface TeacherActivityItem {
  id: string;
  type: "enrollment" | "material" | "submission" | "assessment";
  description: string;
  classroom_name: string | null;
  occurred_at: string;
}

export interface TeacherDashboardPayload {
  teacher: {
    id: number;
    name: string;
    display_name: string | null;
    email: string;
    role: string;
    professional_title: string | null;
    avatar_url: string | null;
    email_verified_at: string | null;
  };
  stats: TeacherDashboardStats;
  classrooms: TeacherClassroomSummary[];
  upcoming_deadlines: TeacherDeadlineItem[];
  recent_activity: TeacherActivityItem[];
  analytics?: {
    performance_trend: { date: string; average_score: number; attempts: number }[];
    completion_status: { name: string; value: number }[];
    classroom_comparison: {
      classroom_id: number;
      classroom_name: string;
      average_score: number;
      completion_rate: number;
      attempts: number;
    }[];
  };
}
