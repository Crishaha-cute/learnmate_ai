import { memo, useEffect, useRef, type CSSProperties } from "react";
import readingDragon from "../../assets/welcome-dragon.png";
import { PetArtwork } from "../PetArtwork";
import "./AnimatedDragon.css";

export type DragonAnimation = "idle" | "studying" | "happy" | "welcome";

export interface AnimatedDragonProps {
  animation?: DragonAnimation;
  size?: number;
  className?: string;
  artwork?: "reading" | "portrait";
}

/** Static artwork supports whole-image movement only; no independent facial animation. */
export const AnimatedDragon = memo(function AnimatedDragon({
  animation = "idle",
  size = 340,
  className = "",
  artwork = "reading",
}: AnimatedDragonProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const safeSize = Number.isFinite(size) && size > 0 ? size : 340;

  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;
    let inViewport = true;
    const updatePlayback = () => {
      container.dataset.paused = String(!inViewport || document.hidden);
    };
    const observer = typeof IntersectionObserver === "undefined" ? null : new IntersectionObserver(
      ([entry]) => {
        inViewport = entry.isIntersecting;
        updatePlayback();
      },
      { threshold: 0.05 },
    );
    observer?.observe(container);
    document.addEventListener("visibilitychange", updatePlayback);
    updatePlayback();
    return () => {
      observer?.disconnect();
      document.removeEventListener("visibilitychange", updatePlayback);
    };
  }, []);

  return <div
    ref={containerRef}
    className={`animated-dragon animated-dragon--${artwork} ${className}`}
    style={{ "--dragon-size": `${safeSize}px` } as CSSProperties}
    data-animation={animation}
  >
    <div className="animated-dragon__entrance" key={animation}>
      <div className="animated-dragon__motion">
        {artwork === "portrait"
          ? <PetArtwork species="dragon" size="hero" />
          : <img src={readingDragon} alt="Purple dragon wearing glasses and reading a book beside a stack of books" width={1300} height={1200} decoding="async" />}
      </div>
    </div>
  </div>;
});
