import { AnimatedPet, type PetAnimation } from "./AnimatedPet";
import type { PetSpecies } from "../types/domain";
const sizes = { sm: 62, md: 100, lg: 142, hero: 220 };
export function PetArtwork({ species, size = "md", className = "", animation = "idle" }: { species: PetSpecies | null; size?: keyof typeof sizes; className?: string; animation?: PetAnimation }) {
  return <AnimatedPet species={species ?? "dragon"} size={sizes[size]} animation={animation} className={`pet-art pet-art-${size} ${className}`} />;
}
