import type { PetDefinition } from "../types/domain";
export const pets: PetDefinition[] = [
  { species: "cat", label: "Cat", position: "0% 0%", accent: "#fff1e8" }, { species: "dog", label: "Dog", position: "50% 0%", accent: "#fff3e5" },
  { species: "fox", label: "Fox", position: "100% 0%", accent: "#fff0e8" }, { species: "dragon", label: "Dragon", position: "0% 100%", accent: "#f1eaff" },
  { species: "rabbit", label: "Rabbit", position: "50% 100%", accent: "#fff0f5" }, { species: "owl", label: "Owl", position: "100% 100%", accent: "#f4eff6" },
];
export const getPet = (species: PetDefinition["species"] | null) => pets.find((pet) => pet.species === species) ?? pets[3];
