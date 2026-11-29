import { useCallback, useEffect, useRef, useState, type ReactNode } from "react";
import type { DemoProfile, PetSpecies } from "../types/domain";
import type { Pet } from "../types/pet";
import { DemoContext, type DemoContextValue } from "./DemoContext";
import { useAuth } from "./useAuth";
import { ApiError } from "../services/api";
import { createPet, getPet, renamePet } from "../services/pets";

interface Draft { species: PetSpecies | null; name: string }
const emptyDraft: Draft = { species: null, name: "" };
const allowed: PetSpecies[] = ["cat", "dog", "fox", "dragon", "rabbit", "owl"];
function restoreDraft(userId: number, email: string): Draft {
  try {
    const draft = sessionStorage.getItem(`learnmate-pet-draft:${userId}`);
    if (draft) {
      const saved = JSON.parse(draft) as Draft;
      return { species: allowed.includes(saved.species as PetSpecies) ? saved.species : null, name: typeof saved.name === "string" ? saved.name.slice(0, 20) : "" };
    }
    const own = localStorage.getItem(`learnmate-pet-profile:${userId}`);
    const legacy = localStorage.getItem("learnmate-demo-profile") ?? sessionStorage.getItem("learnmate-demo-profile");
    const saved = JSON.parse(own ?? legacy ?? "null") as Partial<DemoProfile> | null;
    if (!saved || (!own && saved.email?.trim().toLowerCase() !== email.toLowerCase())) return emptyDraft;
    return { species: allowed.includes(saved.petSpecies as PetSpecies) ? saved.petSpecies ?? null : null, name: typeof saved.petName === "string" ? saved.petName.slice(0, 20) : "" };
  } catch { return emptyDraft; }
}
/** Compatibility presentation adapter. Saved pets, level and XP come only from Laravel. */
export function DemoProvider({ children }: { children: ReactNode }) {
  const { user, isAuthenticated } = useAuth();
  const userId = user?.id;
  const isTeacher = user?.role === "teacher";
  const [pet, setPet] = useState<Pet | null>(null);
  const [draft, setDraft] = useState<Draft>(() => user && !isTeacher ? restoreDraft(user.id, user.email) : emptyDraft);
  const [isPetLoading, setLoading] = useState(Boolean(user) && !isTeacher);
  const [petLoadError, setLoadError] = useState("");
  const [petSaveError, setSaveError] = useState("");
  const saving = useRef(false);
  const refreshPet = useCallback(async (background = false) => {
    if (isTeacher) { setLoading(false); return; }
    if (!background) { setLoading(true); setLoadError(""); }
    try { const result = await getPet(); setPet(result.pet); setLoadError(""); }
    catch (err) { setLoadError(err instanceof Error ? err.message : "Could not load your companion."); }
    finally { if (!background) setLoading(false); }
  }, [isTeacher]);
  useEffect(() => {
    if (!userId || isTeacher) { setLoading(false); return; }
    let active = true;
    void getPet().then(result => { if (active) { setPet(result.pet); setLoadError(""); } })
      .catch((err: unknown) => { if (active) setLoadError(err instanceof Error ? err.message : "Could not load your companion."); })
      .finally(() => { if (active) setLoading(false); });
    const visible = () => { if (document.visibilityState === "visible") void refreshPet(true); };
    document.addEventListener("visibilitychange", visible);
    const changed = () => void refreshPet(true);
    window.addEventListener("learnmate:activity-updated", changed);
    return () => { active = false; document.removeEventListener("visibilitychange", visible); window.removeEventListener("learnmate:activity-updated", changed); };
  }, [userId, isTeacher, refreshPet]);
  const profile: DemoProfile = {
    fullName: user?.name ?? "", email: user?.email ?? "", demoAuthenticated: isAuthenticated,
    petSpecies: pet?.species ?? draft.species, petName: pet?.name ?? draft.name,
    level: pet?.level ?? 1, xp: pet?.xp ?? 0, coins: 0, streak: 0,
    onboardingComplete: Boolean(pet), petSetupComplete: Boolean(pet),
  };
  const value: DemoContextValue = {
    profile, pet, isPetLoading, petLoadError, petSaveError, refreshPet,
    selectPet: species => {
      if (!user || isPetLoading || petLoadError || (pet && pet.species !== species)) return false;
      const next = { species, name: draft.species === species ? draft.name : "" };
      setDraft(next); setSaveError("");
      // This is only an unfinished onboarding draft, never proof of ownership or XP.
      try { sessionStorage.setItem(`learnmate-pet-draft:${user.id}`, JSON.stringify(next)); } catch { /* The in-memory draft remains usable. */ }
      return true;
    },
    namePet: async name => {
      if (!user || saving.current || isPetLoading || petLoadError) return false;
      const clean = name.trim();
      if (!clean || clean.length > 20 || !profile.petSpecies) { setSaveError("Choose a species and a name of 1 to 20 characters."); return false; }
      saving.current = true; setSaveError("");
      try {
        const saved = pet ? await renamePet(clean) : await createPet(profile.petSpecies, clean);
        setPet(saved);
        try { sessionStorage.removeItem(`learnmate-pet-draft:${user.id}`); } catch { /* No credentials or saved pets are stored here. */ }
        return true;
      } catch (err) {
        if (err instanceof ApiError && (err.status === 409 || err.status === 404)) {
          // A different tab/device may have finished setup; re-read the server owner record.
          const result = await getPet().catch(() => null);
          if (result) setPet(result.pet);
        }
        const fields = err instanceof ApiError ? Object.values(err.errors).flat() : [];
        setSaveError(fields[0] ?? (err instanceof Error ? err.message : "Could not save your companion."));
        return false;
      } finally { saving.current = false; }
    },
    resetDemo: () => {
      setDraft(emptyDraft);
      if (user) { try { sessionStorage.removeItem(`learnmate-pet-draft:${user.id}`); } catch { /* Server pet is unaffected. */ } }
    },
  };
  return <DemoContext.Provider value={value}>{children}</DemoContext.Provider>;
}
