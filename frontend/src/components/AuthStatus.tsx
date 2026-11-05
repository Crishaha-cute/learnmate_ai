import { useAuth } from "../hooks/useAuth";
export function AuthStatus() {
  const { error, refreshUser } = useAuth();
  return <main className="setup-page" aria-busy={!error}><p role={error ? "alert" : "status"}>{error || "Checking your session..."}</p>{error && <button className="primary-button" type="button" onClick={() => void refreshUser()}>Try again</button>}</main>;
}
