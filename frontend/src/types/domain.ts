export type PetSpecies = "cat" | "dog" | "fox" | "dragon" | "rabbit" | "owl";
export interface PetDefinition { species: PetSpecies; label: string; position: string; accent: string; }
// Presentation-only profile. demoAuthenticated is derived from AuthContext, never trusted from storage.
export interface DemoProfile { fullName: string; email: string; petSpecies: PetSpecies | null; petName: string; level: number; xp: number; coins: number; streak: number; onboardingComplete: boolean; petSetupComplete: boolean; demoAuthenticated: boolean; }
