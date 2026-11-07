import { AnimatedPet } from "./AnimatedPet";
import "./DragonProgress.css";

export function DragonProgress({ label }: { label: string }) {
  return <div className="dragon-progress" role="progressbar" aria-label={label} aria-valuetext="In progress">
    <div className="dragon-progress-track" aria-hidden="true"><span /></div>
    <span className="dragon-progress-runner" aria-hidden="true"><AnimatedPet species="dragon" size={42} animation="idle" /></span>
  </div>;
}
