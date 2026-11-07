import { useAuth } from "../hooks/useAuth";
import { DragonProgress } from "./DragonProgress";
import { DashboardSkeleton } from "./DashboardSkeleton";
export function AuthStatus() {
  const { error, refreshUser } = useAuth();
  return <main className="setup-page loading-status" aria-busy={!error}>{!error && <DashboardSkeleton />}<div className="loading-status-content">{error ? <><p role="alert">{error}</p><button className="primary-button" type="button" onClick={() => void refreshUser()}>Try again</button></> : <><p role="status">Checking session...</p><DragonProgress label="Checking session" /></>}</div></main>;
}
