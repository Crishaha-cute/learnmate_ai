import { createContext } from "react";
import type { AuthUser, LoginInput, RegistrationInput } from "../types/auth";
export interface AuthContextValue {
  user: AuthUser | null;
  isAuthenticated: boolean;
  isLoading: boolean;
  error: string;
  login: (input: LoginInput) => Promise<AuthUser>;
  loginWithPasskey: (input?: { email?: string; role?: "student" | "teacher" }) => Promise<AuthUser>;
  register: (input: RegistrationInput) => Promise<AuthUser>;
  logout: () => Promise<void>;
  refreshUser: () => Promise<void>;
  updateName: (name: string) => Promise<void>;
}
export const AuthContext = createContext<AuthContextValue | null>(null);
