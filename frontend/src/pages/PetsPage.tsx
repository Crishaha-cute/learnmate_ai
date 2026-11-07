import { ActionIcon } from "../components/ActionIcon";
import { useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { Utensils, Gamepad2, Dumbbell, Palette, Pencil } from "lucide-react";
import { CoinBalance } from "../components/DailyTasks";
import type { PetAnimation } from "../components/AnimatedPet";
import { PetArtwork } from "../components/PetArtwork";
import { ProgressBar } from "../components/ProgressBar";
import { Modal } from "../components/Modal";
import { PetCosmetics, PetAccessory } from "../components/PetCosmetics";
import { getPet } from "../data/pets";
import { useDemo } from "../hooks/useDemo";
import { useWorkspace } from "../hooks/useWorkspace";

export function PetsPage() {
  const { profile, pet } = useDemo();
  const { workspace, update } = useWorkspace();
  const navigate = useNavigate();
  const [message, setMessage] = useState("");
  const [reaction, setReaction] = useState(0);
  const [action, setAction] = useState<PetAnimation>("idle");
  const [styling, setStyling] = useState(false);
  const species = getPet(profile.petSpecies);
  const care = (kind: "fedAt" | "playedAt") => {
    if (update(current => ({ ...current, petCare: { ...current.petCare, [kind]: new Date().toISOString() } }))) {
      setReaction(value => value + 1);
      setAction(kind === "playedAt" ? "play" : "happy");
      setMessage(kind === "fedAt" ? profile.petName + " enjoyed a snack." : "You spent playtime with " + profile.petName + ".");
    }
  };
  return <div className="page pets-page"><div className="page-heading"><div><h1>My Pet</h1></div><div className="dashboard-header-actions"><CoinBalance /><Link className="secondary-button compact" to="/profile"><ActionIcon icon={Pencil} label="Rename pet" /></Link></div></div>
    <article className={"pet-hero-card pet-theme-" + (pet?.theme ?? "lavender")}><div className="pet-cosmetic-art"><PetArtwork key={reaction} species={profile.petSpecies} size="hero" animation={action} /><PetAccessory item={pet?.accessory} /></div><div><h2>{profile.petName}</h2><p>{species.label} · Level {profile.level}</p><div className="xp-row"><ProgressBar value={profile.xp} label="Pet XP" /><strong>{profile.xp} / 100 XP</strong></div></div></article>
    <div className="pet-actions"><button onClick={() => care("fedAt")}><ActionIcon icon={Utensils} label="Feed" /></button><button onClick={() => care("playedAt")}><ActionIcon icon={Gamepad2} label="Play" /></button><button onClick={() => { if (update(current => ({ ...current, petCare: { ...current.petCare, trainedAt: new Date().toISOString() } }))) navigate("/flashcards"); }}><ActionIcon icon={Dumbbell} label="Train" /></button><button onClick={() => setStyling(true)}><ActionIcon icon={Palette} label="Style" /></button></div>
    {message && <p className="notice" role="status">{message}</p>}
    <section className="study-result"><h2>Care</h2><p>Last fed: {workspace.petCare.fedAt ? new Date(workspace.petCare.fedAt).toLocaleString() : "Not yet"}</p><p>Last played: {workspace.petCare.playedAt ? new Date(workspace.petCare.playedAt).toLocaleString() : "Not yet"}</p><p>Care saved on this device. No XP awarded.</p><Link className="text-action" to="/choose-pet">Pet selection</Link></section>
    {styling && <Modal title="Pet cosmetics" onClose={() => setStyling(false)}><PetCosmetics /></Modal>}
  </div>;
}
