export interface AuthUser { id: number; name: string; email: string; email_verified_at?: string | null }
export interface RegistrationInput { name: string; email: string; password: string; password_confirmation: string }
export interface LoginInput { email: string; password: string; remember: boolean }
export type ValidationErrors = Record<string, string[]>;
