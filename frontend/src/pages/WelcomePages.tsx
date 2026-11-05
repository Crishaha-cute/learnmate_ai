import { ArrowRight } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { Brand } from "../components/Brand";
import { PetArtwork } from "../components/PetArtwork";
import { AnimatedDragon } from "../components/mascot/AnimatedDragon";
import { useDemo } from "../hooks/useDemo";

export function SplashPage() {
  const { profile, isPetLoading } = useDemo(); const navigate = useNavigate();
  useEffect(() => { if (isPetLoading) return; const timer = window.setTimeout(() => navigate(profile.onboardingComplete ? "/dashboard" : "/welcome", { replace: true }), 1400); return () => window.clearTimeout(timer); }, [navigate, profile.onboardingComplete, isPetLoading]);
  return <main className="splash-page"><div className="splash-orb orb-one" /><div className="splash-orb orb-two" /><div className="splash-brand"><Brand compact /><h1>LearnMate <span>AI</span></h1><p>Study Smarter.<br />Grow Together.</p></div><PetArtwork species="dragon" size="hero" /><div className="loading-block"><span>Loading your study buddy…</span><div className="loading-track"><i /></div></div></main>;
}

export function LandingPage() {
  return <main className="landing-page">
    <header className="landing-header"><Brand /></header>
    <section className="landing-copy">
      <h1>Study Smarter.<br /><span>Grow Together.</span></h1>
      <p>Turn your lessons into quizzes, earn rewards, and grow your study companion.</p>
    </section>
    <div className="hero-pet"><AnimatedDragon animation="welcome" /></div>
    <footer className="landing-actions">
      <Link className="primary-button" to="/onboarding">Get Started <ArrowRight /></Link>
      <p>Already have an account? <Link to="/login">Sign in</Link></p>
    </footer>
  </main>;
}

interface OnboardingSlide {
  title: string;
  description: string;
  image: string;
  imageAlt: string;
}

const slides: OnboardingSlide[] = [
  {
    title: "AI-Powered Learning",
    description: "Get personalized explanations, practice with quizzes, and build your understanding faster.",
    image: "/onboarding/ai-powered-learning.png",
    imageAlt: "Purple baby dragon learning beside a laptop",
  },
  {
    title: "Earn XP & Rewards",
    description: "Complete lessons and challenges to earn XP, unlock achievements, and track your progress.",
    image: "/onboarding/earn-xp-rewards.png",
    imageAlt: "Purple baby dragon holding a gold reward coin beside books",
  },
  {
    title: "Grow Your Pet",
    description: "Raise your virtual pet as you study. Keep learning, earn XP, and watch your companion evolve!",
    image: "/onboarding/grow-your-pet.png",
    imageAlt: "Happy purple baby dragon beside a pet food bowl",
  },
];
export function OnboardingPage() {
  const [step, setStep] = useState(0);
  const carouselRef = useRef<HTMLDivElement>(null);
  const activeStep = useRef(0);
  const navigate = useNavigate();
  const isLast = step === slides.length - 1;
  const goTo = (index: number) => {
    const carousel = carouselRef.current;
    if (!carousel) return;
    carousel.scrollTo({
      left: Math.max(0, Math.min(index, slides.length - 1)) * carousel.clientWidth,
      behavior: window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth",
    });
  };
  useEffect(() => {
    const alignSlide = () => {
      const carousel = carouselRef.current;
      if (carousel) carousel.scrollTo({ left: activeStep.current * carousel.clientWidth, behavior: "auto" });
    };
    window.addEventListener("resize", alignSlide);
    return () => window.removeEventListener("resize", alignSlide);
  }, []);

  return <main className="onboarding-page">
    <header className="onboarding-topbar">
      <button className="skip-button" type="button" onClick={() => navigate("/register")}>Skip</button>
    </header>
    <div ref={carouselRef} className="onboarding-carousel" role="region" aria-roledescription="carousel" aria-label="LearnMate introduction" tabIndex={0}
      onScroll={event => {
        const carousel = event.currentTarget;
        const index = Math.max(0, Math.min(slides.length - 1, Math.round(carousel.scrollLeft / carousel.clientWidth)));
        activeStep.current = index;
        setStep(index);
      }}
      onKeyDown={event => {
        if (event.key === "ArrowRight" || event.key === "ArrowLeft") {
          event.preventDefault();
          goTo(step + (event.key === "ArrowRight" ? 1 : -1));
        }
      }}>
      {slides.map((slide, index) => <section className="onboarding-slide" key={slide.title} role="group" aria-roledescription="slide" aria-label={`${index + 1} of ${slides.length}`} aria-hidden={index !== step}>
        <div className="onboarding-art"><div className="onboarding-art-backdrop" aria-hidden="true" /><img src={slide.image} alt={slide.imageAlt} draggable={false} /></div>
        <div className="onboarding-copy"><h1>{slide.title}</h1><p>{slide.description}</p></div>
      </section>)}
    </div>
    <p className="sr-only" aria-live="polite">Slide {step + 1} of {slides.length}: {slides[step].title}</p>
    <nav className="onboarding-controls" aria-label="Onboarding navigation">
      <div className="dots" aria-label={`Slide ${step + 1} of ${slides.length}`}>{slides.map((item, index) => <span key={item.title} className={index === step ? "active" : ""} aria-hidden="true" />)}</div>
      <button className="primary-button onboarding-continue" type="button" onClick={() => isLast ? navigate("/register") : goTo(step + 1)}>{isLast ? "Get Started" : "Next"}</button>
    </nav>
  </main>;
}
