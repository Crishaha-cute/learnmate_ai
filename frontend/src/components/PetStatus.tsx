import { useDemo } from "../hooks/useDemo";
import { DragonProgress } from "./DragonProgress";
import { DashboardSkeleton } from "./DashboardSkeleton";
export function PetStatus() {
  const { petLoadError, refreshPet } = useDemo();
  return <main className="setup-page loading-status" aria-busy={!petLoadError}>{!petLoadError && <DashboardSkeleton />}<div className="loading-status-content">{petLoadError ? <><p role="alert">{petLoadError}</p><button className="primary-button" type="button" onClick={() => void refreshPet()}>Try again</button></> : <><p role="status">Loading pet...</p><DragonProgress label="Loading pet" /></>}</div></main>;
}
