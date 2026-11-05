import { useDemo } from "../hooks/useDemo";
export function PetStatus() {
  const { petLoadError, refreshPet } = useDemo();
  return <main className="setup-page" aria-busy={!petLoadError}><p role={petLoadError ? "alert" : "status"}>{petLoadError || "Loading your companion..."}</p>{petLoadError && <button className="primary-button" type="button" onClick={() => void refreshPet()}>Try again</button>}</main>;
}
