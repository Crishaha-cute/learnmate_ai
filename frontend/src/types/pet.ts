import type { PetSpecies } from "./domain";
export interface Pet { id: number; species: PetSpecies; name: string; level: number; xp: number; theme: "lavender" | "rose" | "sky"; accessory: string | null; created_at: string; updated_at: string }
export interface PetResponse { pet: Pet | null }
