export type NotificationType =
  | "classroom_material_added"
  | "classroom_material_updated"
  | "classroom_material_removed"
  | "classroom_quiz_published"
  | "classroom_joined"
  | "classroom_student_joined"
  | "classroom_quiz_completed"
  | "account_security"
  | "system_announcement"
  | string;

export interface AppNotification {
  id: string;
  type: NotificationType;
  title: string;
  message: string;
  classroom_id: number | null;
  classroom_name: string | null;
  material_id: number | null;
  assignment_id: number | null;
  action_url: string | null;
  read_at: string | null;
  created_at: string | null;
}

export interface NotificationsListResponse {
  notifications: AppNotification[];
  unread_count: number;
  meta: {
    current_page: number;
    last_page: number;
    per_page: number;
    total: number;
  };
}

export interface NotificationOpenResponse {
  available: boolean;
  action_url: string | null;
  reason: string | null;
  unread_count: number;
}
