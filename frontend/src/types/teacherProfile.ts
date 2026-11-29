export interface TeacherProfile {
  id: number;
  name: string;
  display_name: string | null;
  email: string;
  role: "teacher";
  professional_title: string | null;
  bio: string | null;
  avatar_url: string | null;
  has_password: boolean;
  email_verified_at: string | null;
  created_at: string | null;
}

export interface UpdateTeacherProfileInput {
  name: string;
  display_name: string | null;
  professional_title: string | null;
  bio: string | null;
}

export interface UpdateTeacherEmailInput {
  email: string;
  current_password?: string;
}

export interface UpdateTeacherPasswordInput {
  current_password?: string;
  password: string;
  password_confirmation: string;
}
