import { createContext } from "react";
import type { DemoProfile, PetSpecies } from "../types/domain";
import type { Pet } from "../types/pet";
export interface DemoContextValue {
  profile: DemoProfile;
  pet: Pet | null;
  isPetLoading: boolean;
  petLoadError: string;
  petSaveError: string;
  refreshPet: (background?: boolean) => Promise<void>;
  selectPet: (species: PetSpecies) => boolean;
  namePet: (name: string) => Promise<boolean>;
  resetDemo: () => void;
}
export const DemoContext = createContext<DemoContextValue | null>(null);
