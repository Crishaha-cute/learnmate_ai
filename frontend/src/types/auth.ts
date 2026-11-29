export type UserRole = "student" | "teacher";
export interface AuthUser {
  id: number;
  name: string;
  display_name?: string | null;
  email: string;
  role?: UserRole;
  avatar_url?: string | null;
  email_verified_at?: string | null;
}
export interface RegistrationInput { name: string; email: string; password: string; password_confirmation: string; role?: UserRole }
export interface LoginInput { email: string; password: string; remember: boolean; role?: UserRole }
export type ValidationErrors = Record<string, string[]>;
