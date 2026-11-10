import { ActionIcon } from "../components/ActionIcon";
import { useState, useEffect } from "react";
import { Link, useNavigate } from "react-router-dom";
import { Utensils, Gamepad2, Dumbbell, Palette, Pencil, Heart, Sparkles, Flame, Star, Clock, ChevronRight, Trophy, Coins } from "lucide-react";
import { CoinBalance } from "../components/DailyTasks";
import type { PetAnimation } from "../components/AnimatedPet";
import { AnimatedPet } from "../components/AnimatedPet";
import { ProgressBar } from "../components/ProgressBar";
import { Modal } from "../components/Modal";
import { PetCosmetics, PetAccessory } from "../components/PetCosmetics";
import { PetPracticeQuiz } from "../components/PetPracticeQuiz";
import { getPet } from "../data/pets";
import { useDemo } from "../hooks/useDemo";
import { useWorkspace } from "../hooks/useWorkspace";
import "../styles/pets-page.css";

/* ── Helpers ── */
function timeAgo(isoDate: string | null): string {
  if (!isoDate) return "Not yet";
  const diff = Date.now() - new Date(isoDate).getTime();
  const minutes = Math.floor(diff / 60000);
  if (minutes < 1) return "Just now";
  if (minutes < 60) return `${minutes}m ago`;
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return `${hours}h ago`;
  const days = Math.floor(hours / 24);
  return `${days}d ago`;
}

function petMood(fedAt: string | null, playedAt: string | null): { label: string; emoji: string; level: number } {
  const now = Date.now();
  const fedAgo = fedAt ? (now - new Date(fedAt).getTime()) / 3600000 : Infinity;
  const playAgo = playedAt ? (now - new Date(playedAt).getTime()) / 3600000 : Infinity;
  const avg = (Math.min(fedAgo, 48) + Math.min(playAgo, 48)) / 2;
  if (avg < 2) return { label: "Ecstatic", emoji: "🤩", level: 4 };
  if (avg < 6) return { label: "Happy", emoji: "😊", level: 3 };
  if (avg < 12) return { label: "Content", emoji: "🙂", level: 2 };
  if (avg < 24) return { label: "Lonely", emoji: "😕", level: 1 };
  return { label: "Needs attention", emoji: "😢", level: 0 };
}

export function PetsPage() {
  const { profile, pet } = useDemo();
  const { workspace, calendar, rewards, update } = useWorkspace();
  const navigate = useNavigate();
  const [message, setMessage] = useState("");
  const [reaction, setReaction] = useState(0);
  const [action, setAction] = useState<PetAnimation>("idle");
  const [styling, setStyling] = useState(false);
  const [showQuiz, setShowQuiz] = useState(false);
  const species = getPet(profile.petSpecies);
  const mood = petMood(workspace.petCare.fedAt, workspace.petCare.playedAt);
  const streak = calendar?.current_streak ?? 0;
  const totalXp = rewards?.total_xp ?? 0;

  /* Auto-clear action message after 3 seconds */
  useEffect(() => {
    if (!message) return;
    const timer = setTimeout(() => setMessage(""), 3000);
    return () => clearTimeout(timer);
  }, [message]);

  const care = (kind: "fedAt" | "playedAt") => {
    if (update(current => ({ ...current, petCare: { ...current.petCare, [kind]: new Date().toISOString() } }))) {
      setReaction(value => value + 1);
      setAction(kind === "playedAt" ? "play" : "happy");
      setMessage(kind === "fedAt" ? profile.petName + " enjoyed a snack! 🍎" : "You spent playtime with " + profile.petName + "! 🎮");
      setTimeout(() => setAction("idle"), 1800);
    }
  };

  return <div className="page pets-page">
    {/* ── PAGE HEADER ── */}
    <div className="page-heading">
      <div><h1>My Pet</h1></div>
      <div className="dashboard-header-actions">
        <CoinBalance />
        <Link className="secondary-button compact" to="/profile">
          <ActionIcon icon={Pencil} label="Rename pet" />
        </Link>
      </div>
    </div>

    {/* ══════════════════ PET HERO SCENE ══════════════════ */}
    <section className={`pet-scene pet-theme-${pet?.theme ?? "lavender"}`}>
      {/* Decorative floating orbs */}
      <div className="scene-orb orb-1" aria-hidden="true" />
      <div className="scene-orb orb-2" aria-hidden="true" />
      <div className="scene-orb orb-3" aria-hidden="true" />

      <div className="pet-scene-art">
        <AnimatedPet
          key={reaction}
          species={profile.petSpecies ?? "dragon"}
          size="100%"
          animation={action}
        />
        <PetAccessory item={pet?.accessory} />
      </div>

      <div className="pet-scene-info">
        <span className="pet-species-tag">{species.label}</span>
        <h2 className="pet-name">{profile.petName}</h2>
        <div className="pet-level-badge">
          <Star aria-hidden="true" />
          Level {profile.level}
        </div>
        <div className="pet-xp-section">
          <ProgressBar value={profile.xp} label="Pet XP" />
          <div className="pet-xp-label">
            <span>{profile.xp} / 100 XP</span>
            <span>Next level</span>
          </div>
        </div>
      </div>

      {/* Mood indicator */}
      <div className="pet-mood" title={`Mood: ${mood.label}`}>
        <span className="mood-emoji">{mood.emoji}</span>
        <span className="mood-text">{mood.label}</span>
        <div className="mood-bar">
          {Array.from({ length: 4 }, (_, i) => (
            <span key={i} className={`mood-pip${i < mood.level ? " active" : ""}`} />
          ))}
        </div>
      </div>
    </section>

    {/* Action feedback toast */}
    {message && <div className="pet-toast" role="status" aria-live="polite">{message}</div>}

    {/* ══════════════════ CARE ACTIONS ══════════════════ */}
    <section className="pet-care-actions" aria-label="Pet care actions">
      <button className="care-btn" onClick={() => care("fedAt")}>
        <span className="care-icon feed"><Utensils aria-hidden="true" /></span>
        <strong>Feed</strong>
        <small>{timeAgo(workspace.petCare.fedAt)}</small>
      </button>
      <button className="care-btn" onClick={() => care("playedAt")}>
        <span className="care-icon play"><Gamepad2 aria-hidden="true" /></span>
        <strong>Play</strong>
        <small>{timeAgo(workspace.petCare.playedAt)}</small>
      </button>
      <button className="care-btn" onClick={() => {
        if (update(current => ({ ...current, petCare: { ...current.petCare, trainedAt: new Date().toISOString() } }))) navigate("/flashcards");
      }}>
        <span className="care-icon train"><Dumbbell aria-hidden="true" /></span>
        <strong>Train</strong>
        <small>Flashcards</small>
      </button>
      <button className="care-btn" onClick={() => setStyling(true)}>
        <span className="care-icon style"><Palette aria-hidden="true" /></span>
        <strong>Style</strong>
        <small>Cosmetics</small>
      </button>
    </section>

    {/* ══════════════════ STATS & INFO ══════════════════ */}
    <div className="pet-info-grid">
      {/* Pet stats card */}
      <section className="pet-stats-card">
        <h2>Pet Stats</h2>
        <div className="pet-stat-rows">
          <div className="pet-stat-item">
            <span className="pet-stat-icon"><Heart aria-hidden="true" /></span>
            <div>
              <strong>Mood</strong>
              <small>{mood.emoji} {mood.label}</small>
            </div>
          </div>
          <div className="pet-stat-item">
            <span className="pet-stat-icon"><Flame aria-hidden="true" /></span>
            <div>
              <strong>Streak</strong>
              <small>{streak} day{streak !== 1 ? "s" : ""}</small>
            </div>
          </div>
          <div className="pet-stat-item">
            <span className="pet-stat-icon"><Sparkles aria-hidden="true" /></span>
            <div>
              <strong>Total XP</strong>
              <small>{totalXp.toLocaleString()}</small>
            </div>
          </div>
          <div className="pet-stat-item">
            <span className="pet-stat-icon"><Coins aria-hidden="true" /></span>
            <div>
              <strong>Coins</strong>
              <small>{rewards?.coins?.toLocaleString() ?? "—"}</small>
            </div>
          </div>
        </div>
      </section>

      {/* Care history card */}
      <section className="pet-care-card">
        <h2>Care History</h2>
        <div className="care-history-rows">
          <div className="care-history-item">
            <span className="care-history-icon"><Clock aria-hidden="true" /></span>
            <div>
              <strong>Last fed</strong>
              <small>{workspace.petCare.fedAt ? new Date(workspace.petCare.fedAt).toLocaleString() : "Not fed yet"}</small>
            </div>
          </div>
          <div className="care-history-item">
            <span className="care-history-icon"><Clock aria-hidden="true" /></span>
            <div>
              <strong>Last played</strong>
              <small>{workspace.petCare.playedAt ? new Date(workspace.petCare.playedAt).toLocaleString() : "Not played yet"}</small>
            </div>
          </div>
          <div className="care-history-item">
            <span className="care-history-icon"><Clock aria-hidden="true" /></span>
            <div>
              <strong>Last trained</strong>
              <small>{workspace.petCare.trainedAt ? new Date(workspace.petCare.trainedAt).toLocaleString() : "Not trained yet"}</small>
            </div>
          </div>
        </div>
        <p className="care-note">Care is saved on this device. Pet XP is earned through quizzes and study sessions.</p>
      </section>
    </div>

    {/* ══════════════════ SAMPLE QUIZ ══════════════════ */}
    <section className="pet-quiz-section">
      <div className="section-heading">
        <h2>Train Your Pet</h2>
        <button className="text-action" type="button" onClick={() => setShowQuiz(!showQuiz)}>
          {showQuiz ? "Hide" : "Quick quiz"} <ChevronRight aria-hidden="true" />
        </button>
      </div>
      {showQuiz ? (
        <PetPracticeQuiz />
      ) : (
        <div className="quiz-prompt-card" onClick={() => setShowQuiz(true)} role="button" tabIndex={0} onKeyDown={e => { if (e.key === "Enter" || e.key === " ") setShowQuiz(true); }}>
          <div className="quiz-prompt-art">
            <AnimatedPet species={profile.petSpecies ?? "dragon"} animation="studying" size={100} />
          </div>
          <div className="quiz-prompt-copy">
            <h3>Answer a quick question</h3>
            <p>Help {profile.petName} learn and earn daily rewards.</p>
          </div>
          <ChevronRight className="quiz-prompt-arrow" aria-hidden="true" />
        </div>
      )}
    </section>

    {/* ══════════════════ QUICK LINKS ══════════════════ */}
    <section className="pet-links">
      <Link className="pet-link-card" to="/choose-pet">
        <span className="pet-link-icon"><Trophy aria-hidden="true" /></span>
        <div>
          <strong>Pet Collection</strong>
          <small>View all pet species</small>
        </div>
        <ChevronRight aria-hidden="true" />
      </Link>
      <Link className="pet-link-card" to="/progress">
        <span className="pet-link-icon"><Flame aria-hidden="true" /></span>
        <div>
          <strong>Study Progress</strong>
          <small>Track your learning journey</small>
        </div>
        <ChevronRight aria-hidden="true" />
      </Link>
    </section>

    {/* ── MODALS ── */}
    {styling && <Modal title="Pet Cosmetics" animated onClose={() => setStyling(false)}><PetCosmetics /></Modal>}
  </div>;
}
