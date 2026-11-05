import { useState } from "react";
import { AnimatedPet, type PetAnimation } from "./AnimatedPet";
import { pets } from "../data/pets";
import type { PetSpecies } from "../types/domain";

const actions: PetAnimation[] = ["idle", "blink", "happy", "studying", "play"];
export function PetAnimationPreview() {
  const [species, setSpecies] = useState<PetSpecies>("cat");
  const [action, setAction] = useState<PetAnimation>("idle");
  const [replay, setReplay] = useState(0);
  const trigger = (next: PetAnimation) => { setAction(next); setReplay(value => value + 1); };
  return <section className="pet-preview" aria-labelledby="pet-preview-heading"><h2 id="pet-preview-heading">Animation preview</h2>
    <p>Five supplied poses per species with subtle whole-image movement. No learning rewards are awarded here.</p>
    <label>Companion<select value={species} onChange={event => setSpecies(event.target.value as PetSpecies)}>{pets.map(pet => <option key={pet.species} value={pet.species}>{pet.label}</option>)}</select></label>
    <div className="pet-preview-stage"><AnimatedPet key={`${species}-${replay}`} species={species} animation={action} size={220} /></div>
    <div className="dialog-actions">{actions.map(value => <button key={value} className="secondary-button" aria-pressed={action === value} onClick={() => trigger(value)}>{value}</button>)}</div>
    <button className="text-action" onClick={() => trigger("happy")}>Test correct-answer reaction (preview only)</button>
    <p className="storage-note">Happy uses wag for dog and think for owl. Play uses cat stretch, dog pounce, fox/rabbit hop, dragon flight, or owl wings-open. Detailed tail, limb, and wing cycles need additional frames. Reduced motion disables automatic blinking and movement.</p>
  </section>;
}
