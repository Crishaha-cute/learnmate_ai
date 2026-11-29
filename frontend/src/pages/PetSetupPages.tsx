import { ArrowLeft, Check, PawPrint, X } from "lucide-react";
import { useRef, useState, type FormEvent } from "react";
import { Navigate, useNavigate } from "react-router-dom";
import { useAuth } from "../hooks/useAuth";
import { AuthStatus } from "../components/AuthStatus";
import { PetStatus } from "../components/PetStatus";
import { PetArtwork } from "../components/PetArtwork";
import { pets } from "../data/pets";
import { useDemo } from "../hooks/useDemo";
import type { PetSpecies } from "../types/domain";

function SetupHeader({ step, title, text }: { step: number; title: string; text: string }) {
  const navigate = useNavigate();
  const { pet } = useDemo();
  return <><button className="back-button" type="button" aria-label={step === 1 ? "Back" : "Back to pet selection"} onClick={() => navigate(step === 1 ? pet ? "/pets" : "/onboarding" : "/choose-pet")}><ArrowLeft /></button><div className="setup-progress" role="progressbar" aria-label="Pet setup" aria-valuemin={0} aria-valuemax={2} aria-valuenow={step}><span style={{ width: `${step * 50}%` }} /></div><header className="setup-title"><h1>{title}</h1><p>{text}</p></header></>;
}
export function ChoosePetPage() {
  const { profile, pet, selectPet, petSaveError, isPetLoading, petLoadError } = useDemo();
  const { user, isLoading, isAuthenticated, error: authError } = useAuth();
  const navigate = useNavigate();
  const [selected, setSelected] = useState<PetSpecies | null>(profile.petSpecies);
  if (isLoading || authError) return <AuthStatus />;
  if (!isAuthenticated) return <Navigate to="/login" replace />;
  if (user?.role === "teacher") return <Navigate to="/teacher/dashboard" replace />;
  if (isPetLoading || petLoadError) return <PetStatus />;
  const active = pet?.species ?? selected;
  const continueSetup = () => { if (active && selectPet(active)) navigate("/name-pet"); };
  return <main className="setup-page"><SetupHeader step={1} title="Choose a pet" text={pet ? "Pet saved. Rename next; species is fixed." : "Pick your study buddy."} /><section className="pet-grid" aria-label="Choose a study companion">{pets.map(candidate => <button type="button" key={candidate.species} disabled={Boolean(pet)} aria-pressed={active === candidate.species} className={`pet-choice ${active === candidate.species ? "selected" : ""}`} onClick={() => setSelected(candidate.species)} style={{ background: candidate.accent }}><PetArtwork species={candidate.species} size="md" animation={active === candidate.species ? "happy" : "idle"} /><strong>{candidate.label}</strong>{active === candidate.species && <span className="selected-check"><Check /></span>}</button>)}</section>{petSaveError && <p className="form-error" role="alert">{petSaveError}</p>}<button className="primary-button full-button setup-continue" type="button" disabled={!active} onClick={continueSetup}>Continue</button></main>;
}
export function NamePetPage() {
  const { profile, pet, isPetLoading, petLoadError } = useDemo();
  const { user, isLoading, isAuthenticated, error: authError } = useAuth();
  if (isLoading || authError) return <AuthStatus />;
  if (!isAuthenticated) return <Navigate to="/login" replace />;
  if (user?.role === "teacher") return <Navigate to="/teacher/dashboard" replace />;
  if (isPetLoading || petLoadError) return <PetStatus />;
  if (!profile.petSpecies) return <Navigate to="/choose-pet" replace />;
  return <NamePetForm key={pet?.id ?? "new"} />;
}
function NamePetForm() {
  const { profile, pet, namePet, petSaveError } = useDemo();
  const navigate = useNavigate();
  const [name, setName] = useState(profile.petName);
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);
  const submitting = useRef(false);
  const submit = async (event: FormEvent) => {
    event.preventDefault();
    if (submitting.current) return;
    const clean = name.trim();
    if (!clean || clean.length > 20) { setError("Use 1 to 20 characters."); return; }
    submitting.current = true; setSaving(true);
    try { if (await namePet(clean)) navigate("/dashboard", { replace: true }); }
    finally { submitting.current = false; setSaving(false); }
  };
  return <main className="setup-page name-page"><SetupHeader step={2} title="Name your pet" text="1-20 characters." /><div className="name-pet-stage"><PetArtwork species={profile.petSpecies} size="hero" /><p>{name.trim() || "Your new friend"}</p></div>{petSaveError && <p className="form-error" role="alert">{petSaveError}</p>}<form onSubmit={submit} aria-busy={saving}><label className="name-input"><span><PawPrint /> Pet name</span><div><input aria-invalid={Boolean(error)} aria-describedby="pet-name-error pet-name-count" autoComplete="off" value={name} maxLength={20} disabled={saving} onChange={event => { setName(event.target.value); setError(""); }} placeholder="e.g. Draco" autoFocus />{name && <button disabled={saving} type="button" aria-label="Clear pet name" onClick={() => setName("")}><X /></button>}</div></label><div className="input-meta"><span id="pet-name-error" className="form-error" role="status">{error}</span><span id="pet-name-count">{name.length} / 20</span></div><button className="primary-button full-button" disabled={!name.trim() || saving}>{saving ? "Saving..." : pet ? "Save" : "Start"}</button></form></main>;
}
