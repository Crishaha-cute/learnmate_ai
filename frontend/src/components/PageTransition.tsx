import { useLayoutEffect } from "react";
import { useLocation } from "react-router-dom";

/** Animate page content while keeping the navigation stationary. */
export function PageTransition() {
  const { pathname } = useLocation();

  useLayoutEffect(() => {
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;

    const page = document.querySelector<HTMLElement>(
      ".app-content > .page, .landing-page, .auth-page, .setup-page, .onboarding-page, .splash-page",
    );
    if (!page || typeof page.animate !== "function") return;

    const animation = page.animate(
      [
        { opacity: 0, transform: "translateY(8px)" },
        { opacity: 1, transform: "translateY(0)" },
      ],
      { duration: 450, easing: "cubic-bezier(0.22, 1, 0.36, 1)" },
    );

    return () => animation.cancel();
  }, [pathname]);

  return null;
}
