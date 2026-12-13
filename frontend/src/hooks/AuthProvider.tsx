import { useCallback, useEffect, useState, type ReactNode } from "react";
import { AuthContext } from "./AuthContext";
import type { AuthUser, LoginInput, RegistrationInput } from "../types/auth";
import { ApiError, initializeCsrf, request } from "../services/api";
import { authenticateWithPasskey } from "../services/passkeys";

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<AuthUser | null>(null);
  const [isLoading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const restoreUser = useCallback(async () => {
    try { setUser(await request<AuthUser>("/api/user")); setError(""); }
    catch (err) {
      setUser(null);
      setError(err instanceof ApiError && err.status === 401 ? "" : err instanceof Error ? err.message : "Could not check your session.");
    } finally { setLoading(false); }
  }, []);
  const refreshUser = useCallback(async () => { setLoading(true); setError(""); await restoreUser(); }, [restoreUser]);
  useEffect(() => {
    let active = true;
    void request<AuthUser>("/api/user").then(current => {
      if (active) { setUser(current); setError(""); }
    }).catch((err: unknown) => {
      if (!active) return;
      setUser(null);
      setError(err instanceof ApiError && err.status === 401 ? "" : err instanceof Error ? err.message : "Could not check your session.");
    }).finally(() => { if (active) setLoading(false); });
    const expired = () => setUser(null);
    window.addEventListener("learnmate:session-expired", expired);
    const visible = () => { if (document.visibilityState === "visible") void restoreUser(); };
    document.addEventListener("visibilitychange", visible);
    return () => { active = false; window.removeEventListener("learnmate:session-expired", expired); document.removeEventListener("visibilitychange", visible); };
  }, [restoreUser]);
  const login = async (input: LoginInput) => {
    await initializeCsrf();
    const result = await request<{ user: AuthUser }>("/login", { method: "POST", body: JSON.stringify(input) });
    setError(""); setUser(result.user); return result.user;
  };
  const loginWithPasskey = async (input?: { email?: string; role?: "student" | "teacher" }) => {
    const authedUser = await authenticateWithPasskey(input);
    setError(""); setUser(authedUser); return authedUser;
  };
  const register = async (input: RegistrationInput) => {
    await initializeCsrf();
    const result = await request<{ user: AuthUser }>("/register", { method: "POST", body: JSON.stringify(input) });
    setError(""); setUser(result.user); return result.user;
  };
  const logout = async () => {
    try { await request<void>("/logout", { method: "POST" }); }
    catch (err) { if (!(err instanceof ApiError && err.status === 401)) throw err; }
    setUser(null); setError("");
  };
  const updateName = async (name: string) => {
    setUser(await request<AuthUser>("/api/user", { method: "PATCH", body: JSON.stringify({ name: name.trim() }) }));
  };
  return <AuthContext.Provider value={{ user, isAuthenticated: user !== null, isLoading, error, login, loginWithPasskey, register, logout, refreshUser, updateName }}>{children}</AuthContext.Provider>;
}
