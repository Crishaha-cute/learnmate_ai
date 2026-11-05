import type { Pet, PetResponse } from "../types/pet";
import type { PetSpecies } from "../types/domain";
import { request } from "./api";
export const getPet = () => request<PetResponse>("/api/pet");
export async function createPet(species: PetSpecies, name: string): Promise<Pet> {
  const response = await request<PetResponse>("/api/pet", { method: "POST", body: JSON.stringify({ species, name: name.trim() }) });
  if (!response.pet) throw new Error("The pet could not be saved. Please try again.");
  return response.pet;
}
export async function renamePet(name: string): Promise<Pet> {
  const response = await request<PetResponse>("/api/pet", { method: "PATCH", body: JSON.stringify({ name: name.trim() }) });
  if (!response.pet) throw new Error("The pet could not be updated. Please try again.");
  return response.pet;
}
