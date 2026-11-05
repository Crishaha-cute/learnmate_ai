import { useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { Utensils, Gamepad2, Dumbbell, Palette } from "lucide-react";
import { CoinBalance } from "../components/DailyTasks";
import type { PetAnimation } from "../components/AnimatedPet";
import { PetArtwork } from "../components/PetArtwork";
import { ProgressBar } from "../components/ProgressBar";
import { Modal } from "../components/Modal";
import { getPet } from "../data/pets";
import { useDemo } from "../hooks/useDemo";
import { useWorkspace } from "../hooks/useWorkspace";

export function PetsPage() {
  const { profile } = useDemo();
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
  return <div className="page pets-page"><div className="page-heading"><div><p>Your study companion</p><h1>My Pet</h1></div><div className="dashboard-header-actions"><CoinBalance /><Link className="secondary-button compact" to="/profile">Rename</Link></div></div>
    <article className={"pet-hero-card pet-theme-" + workspace.petCare.theme}><PetArtwork key={reaction} species={profile.petSpecies} size="hero" animation={action} /><div><span>ACTIVE COMPANION</span><h2>{profile.petName}</h2><p>{species.label} · Level {profile.level}</p><div className="xp-row"><ProgressBar value={profile.xp} label="Pet XP" /><strong>{profile.xp} / 100 XP</strong></div></div></article>
    <div className="pet-actions"><button onClick={() => care("fedAt")}><Utensils /><span>Feed</span></button><button onClick={() => care("playedAt")}><Gamepad2 /><span>Play</span></button><button onClick={() => { if (update(current => ({ ...current, petCare: { ...current.petCare, trainedAt: new Date().toISOString() } }))) navigate("/flashcards"); }}><Dumbbell /><span>Train</span></button><button onClick={() => setStyling(true)}><Palette /><span>Style</span></button></div>
    {message && <p className="notice" role="status">{message}</p>}
    <section className="study-result"><h2>Companion care</h2><p>Last fed: {workspace.petCare.fedAt ? new Date(workspace.petCare.fedAt).toLocaleString() : "Not yet"}</p><p>Last played: {workspace.petCare.playedAt ? new Date(workspace.petCare.playedAt).toLocaleString() : "Not yet"}</p><p>Care actions are saved locally and do not award learning XP.</p><Link className="text-action" to="/choose-pet">View companion selection</Link></section>
    {styling && <Modal title="Style your companion space" onClose={() => setStyling(false)}><div className="theme-options">{(["lavender", "rose", "sky"] as const).map(theme => <button className={"secondary-button pet-theme-" + theme} aria-pressed={workspace.petCare.theme === theme} key={theme} onClick={() => { if (update(current => ({ ...current, petCare: { ...current.petCare, theme } }))) { setStyling(false); setMessage("Companion space updated."); } }}>{theme[0].toUpperCase() + theme.slice(1)}</button>)}</div></Modal>}
  </div>;
}
