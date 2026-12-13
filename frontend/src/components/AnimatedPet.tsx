import { useContext, useEffect, useState } from "react";
import type { PetSpecies } from "../types/domain";
import type { EquippedAccessoryLayer } from "../types/accessories";
import { DemoContext } from "../hooks/DemoContext";
import { PetAccessoryLayers } from "./PetAccessoryLayers";
import "./AnimatedPet.css";

export type PetAnimation = "idle" | "blink" | "happy" | "studying" | "play";

interface AnimatedPetProps {
  species: PetSpecies;
  animation?: PetAnimation;
  size?: number | `${number}%`;
  className?: string;
  accessories?: EquippedAccessoryLayer[];
  showAccessories?: boolean;
}

export function AnimatedPet(props: AnimatedPetProps) {
  return <PetPose key={`${props.species}-${props.animation ?? "idle"}`} {...props} />;
}

function PetPose({
  species,
  animation = "idle",
  size = 142,
  className = "",
  accessories,
  showAccessories = true,
}: AnimatedPetProps) {
  const [blinking, setBlinking] = useState(false);
  const [failed, setFailed] = useState<string[]>([]);
  const demo = useContext(DemoContext);

  useEffect(() => {
    const motion = window.matchMedia("(prefers-reduced-motion: reduce)");
    let timer: ReturnType<typeof setTimeout>;
    const schedule = () => {
      timer = setTimeout(() => {
        if (motion.matches || document.hidden || animation !== "idle") {
          schedule();
          return;
        }
        setBlinking(true);
        timer = setTimeout(() => {
          setBlinking(false);
          schedule();
        }, 180);
      }, 4000 + Math.random() * 3500);
    };
    schedule();
    return () => clearTimeout(timer);
  }, [species, animation]);

  const action = animation === "idle" && blinking ? "blink" : animation;
  const requested = `${import.meta.env.BASE_URL}pets/${species}/${action}.webp`;
  const idle = `${import.meta.env.BASE_URL}pets/${species}/idle.webp`;
  const src = failed.includes(requested) ? idle : requested;

  const activeAccessories = showAccessories
    ? (accessories ?? demo?.pet?.equipped_accessories ?? [])
    : [];

  return (
    <span className={`animated-pet ${className}`} data-action={action} style={{ width: size, height: size }}>
      <span className="pet-layer-canvas">
        {activeAccessories.length > 0 && (
          <PetAccessoryLayers species={species} accessories={activeAccessories} layerFilter="behind" />
        )}
        {failed.includes(src) ? (
          <span role="img" aria-label={`${species} illustration unavailable`}>🐾</span>
        ) : (
          <img
            className="pet-base-sprite"
            src={src}
            width={240}
            height={200}
            alt={`${species} companion — ${action} pose`}
            decoding="async"
            onError={() => setFailed((current) => (current.includes(src) ? current : [...current, src]))}
          />
        )}
        {activeAccessories.length > 0 && (
          <PetAccessoryLayers species={species} accessories={activeAccessories} layerFilter="front" />
        )}
      </span>
    </span>
  );
}
