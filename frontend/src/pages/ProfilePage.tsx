import { useState, type FormEvent } from "react";
import { Link } from "react-router-dom";
import {
  Award,
  Bell,
  BookOpen,
  CheckCircle2,
  ChevronRight,
  Flame,
  Layers,
  Pencil,
  Settings,
  ShieldCheck,
  X,
  Zap,
} from "lucide-react";
import { AnimatedPet } from "../components/AnimatedPet";
import { Modal } from "../components/Modal";
import { EmailVerificationNotice } from "./RecoveryPages";
import { useAuth } from "../hooks/useAuth";
import { useDemo } from "../hooks/useDemo";
import { useWorkspace } from "../hooks/useWorkspace";
import { toast } from "../services/toast";

function getInitials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return "S";
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
}

export function ProfilePage() {
  const { user, updateName } = useAuth();
  const { profile, pet, namePet } = useDemo();
  const { workspace, calendar, rewards, update } = useWorkspace();

  const [editing, setEditing] = useState(false);
  const [saving, setSaving] = useState(false);
  const [fullName, setFullName] = useState(profile.fullName);
  const [petName, setPetName] = useState(profile.petName);
  const [status, setStatus] = useState<{ type: "ok" | "err"; text: string } | null>(null);
  const [privacyOpen, setPrivacyOpen] = useState(false);

  const startEditing = () => {
    setFullName(profile.fullName);
    setPetName(profile.petName);
    setStatus(null);
    setEditing(true);
  };

  const cancelEditing = () => {
    setFullName(profile.fullName);
    setPetName(profile.petName);
    setStatus(null);
    setEditing(false);
  };

  const save = async (event: FormEvent) => {
    event.preventDefault();
    const trimmedName = fullName.trim();
    const trimmedPet = petName.trim();
    if (!trimmedName || trimmedPet.length < 1 || trimmedPet.length > 20) {
      const msg = "Enter your name and a pet name of 1–20 characters.";
      setStatus({ type: "err", text: msg });
      toast.warning(msg);
      return;
    }
    if (saving) return;
    setSaving(true);
    setStatus(null);
    try {
      await updateName(trimmedName);
      if (await namePet(trimmedPet)) {
        setStatus({ type: "ok", text: "Profile updated." });
        toast.success("Profile updated.");
        setEditing(false);
      } else {
        const msg = "Account name saved, but the pet name could not be saved. Please retry.";
        setStatus({ type: "err", text: msg });
        toast.warning(msg);
      }
    } catch (err) {
      const msg = err instanceof Error ? err.message : "Could not save profile.";
      setStatus({ type: "err", text: msg });
      toast.error(msg);
    } finally {
      setSaving(false);
    }
  };

  const isVerified = Boolean(user?.email_verified_at);
  const roleLabel = user?.role === "teacher" ? "Teacher" : "Student";

  return (
    <div className="page feature-page max-w-[960px] space-y-5">
      <header className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="text-xs font-semibold uppercase tracking-wide text-violet-700 m-0">
            Account
          </p>
          <h1 className="m-0 mt-0.5 text-2xl sm:text-3xl font-bold tracking-tight text-slate-900">
            Profile
          </h1>
          <p className="text-sm text-slate-500 mt-1 mb-0">
            Manage your personal details, study companion, and account overview.
          </p>
        </div>
        <Link
          to="/settings"
          className="secondary-button compact !min-h-[38px] !px-3 inline-flex items-center gap-1.5 shrink-0 no-underline text-xs sm:text-sm"
        >
          <Settings className="w-4 h-4 shrink-0" aria-hidden="true" />
          <span>Settings</span>
        </Link>
      </header>

      <EmailVerificationNotice />

      {/* Profile Summary & Editor Card */}
      <section className="rounded-2xl border border-violet-100 bg-white p-4 sm:p-6 shadow-sm">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-5 border-b border-slate-100">
          <div className="flex items-center gap-3.5 min-w-0">
            <div className="w-14 h-14 sm:w-16 sm:h-16 rounded-2xl bg-violet-100 text-violet-800 font-bold text-lg sm:text-xl flex items-center justify-center shrink-0 overflow-hidden border border-violet-200">
              {user?.avatar_url ? (
                <img
                  src={user.avatar_url}
                  alt={profile.fullName}
                  className="w-full h-full object-cover"
                />
              ) : (
                <span>{getInitials(profile.fullName)}</span>
              )}
            </div>
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2 mb-1">
                <span className="inline-flex items-center px-2 py-0.5 rounded-full bg-violet-50 text-violet-700 text-[11px] font-semibold">
                  {roleLabel}
                </span>
                {isVerified && (
                  <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-emerald-50 text-emerald-700 text-[11px] font-semibold">
                    <CheckCircle2 className="w-3 h-3" aria-hidden="true" />
                    Verified
                  </span>
                )}
              </div>
              <h2 className="m-0 text-lg sm:text-xl font-bold text-slate-900 truncate">
                {profile.fullName || "Student"}
              </h2>
              <p className="m-0 text-xs sm:text-sm text-slate-500 truncate">
                {profile.email}
              </p>
            </div>
          </div>

          {!editing && (
            <button
              type="button"
              onClick={startEditing}
              className="secondary-button compact w-full sm:w-auto !min-h-[40px] inline-flex items-center justify-center gap-1.5 shrink-0"
            >
              <Pencil className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Edit Profile</span>
            </button>
          )}
        </div>

        {status && (
          <p
            className={`mt-4 mb-0 text-sm rounded-xl px-3.5 py-2.5 ${
              status.type === "ok"
                ? "bg-emerald-50 text-emerald-800 border border-emerald-200"
                : "bg-rose-50 text-rose-800 border border-rose-200"
            }`}
            role="status"
          >
            {status.text}
          </p>
        )}

        {editing ? (
          <form className="standard-form mt-5" onSubmit={save}>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <label>
                Full name
                <input
                  required
                  maxLength={80}
                  autoComplete="name"
                  value={fullName}
                  onChange={(event) => setFullName(event.target.value)}
                  disabled={saving}
                />
              </label>
              <label>
                Email address
                <input
                  type="email"
                  value={profile.email}
                  readOnly
                  className="bg-slate-50 text-slate-500 cursor-not-allowed"
                />
              </label>
            </div>
            <label>
              Study companion name
              <input
                required
                minLength={1}
                maxLength={20}
                value={petName}
                onChange={(event) => setPetName(event.target.value)}
                disabled={saving}
              />
            </label>
            <div className="flex flex-col-reverse sm:flex-row sm:items-center gap-2.5 pt-2">
              <button
                type="button"
                className="secondary-button w-full sm:w-auto min-h-[44px] inline-flex items-center justify-center gap-1.5"
                disabled={saving}
                onClick={cancelEditing}
              >
                <X className="w-4 h-4" aria-hidden="true" />
                <span>Cancel</span>
              </button>
              <button
                type="submit"
                className="primary-button w-full sm:w-auto min-h-[44px]"
                disabled={saving}
              >
                {saving ? "Saving…" : "Save changes"}
              </button>
            </div>
          </form>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-5">
            <div className="rounded-xl border border-slate-100 bg-slate-50/60 p-3.5">
              <div className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">
                Full name
              </div>
              <div className="text-sm font-semibold text-slate-900 mt-1 break-words">
                {profile.fullName || "—"}
              </div>
            </div>
            <div className="rounded-xl border border-slate-100 bg-slate-50/60 p-3.5 flex items-center justify-between gap-3">
              <div className="min-w-0">
                <div className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">
                  Study companion
                </div>
                <div className="text-sm font-semibold text-slate-900 mt-1 truncate">
                  {pet?.name ?? profile.petName}
                </div>
                <div className="text-xs text-slate-500 capitalize">
                  {pet ? `${pet.species} · Level ${pet.level}` : profile.petSpecies ?? "Companion"}
                </div>
              </div>
              {profile.petSpecies && (
                <div className="shrink-0">
                  <AnimatedPet species={profile.petSpecies} size={52} animation="idle" />
                </div>
              )}
            </div>
          </div>
        )}
      </section>

      {/* Account Statistics & Learning Activity */}
      <section className="rounded-2xl border border-violet-100 bg-white p-4 sm:p-5 shadow-sm">
        <div className="flex items-center justify-between gap-2 mb-3.5">
          <h2 className="m-0 text-base font-bold text-slate-900 flex items-center gap-2">
            <Award className="w-4 h-4 text-violet-600" aria-hidden="true" />
            <span>Learning Overview</span>
          </h2>
          <Link
            to="/progress"
            className="text-xs font-semibold text-violet-700 hover:text-violet-900 inline-flex items-center gap-0.5 no-underline"
          >
            <span>Full progress</span>
            <ChevronRight className="w-3.5 h-3.5" aria-hidden="true" />
          </Link>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 sm:gap-3">
          <div className="rounded-xl border border-slate-100 bg-slate-50/60 p-3">
            <div className="flex items-center gap-1.5 text-xs font-medium text-slate-500">
              <Zap className="w-3.5 h-3.5 text-violet-600 shrink-0" aria-hidden="true" />
              <span>Learning XP</span>
            </div>
            <div className="text-lg sm:text-xl font-bold text-slate-900 mt-1">
              {rewards?.total_xp ?? "—"}
            </div>
          </div>
          <div className="rounded-xl border border-slate-100 bg-slate-50/60 p-3">
            <div className="flex items-center gap-1.5 text-xs font-medium text-slate-500">
              <Flame className="w-3.5 h-3.5 text-rose-500 shrink-0" aria-hidden="true" />
              <span>Streak</span>
            </div>
            <div className="text-lg sm:text-xl font-bold text-slate-900 mt-1">
              {calendar ? `${calendar.current_streak}d` : "—"}
            </div>
          </div>
          <div className="rounded-xl border border-slate-100 bg-slate-50/60 p-3">
            <div className="flex items-center gap-1.5 text-xs font-medium text-slate-500">
              <BookOpen className="w-3.5 h-3.5 text-blue-600 shrink-0" aria-hidden="true" />
              <span>Materials</span>
            </div>
            <div className="text-lg sm:text-xl font-bold text-slate-900 mt-1">
              {workspace.materials.length}
            </div>
          </div>
          <div className="rounded-xl border border-slate-100 bg-slate-50/60 p-3">
            <div className="flex items-center gap-1.5 text-xs font-medium text-slate-500">
              <Layers className="w-3.5 h-3.5 text-emerald-600 shrink-0" aria-hidden="true" />
              <span>Flashcards</span>
            </div>
            <div className="text-lg sm:text-xl font-bold text-slate-900 mt-1">
              {workspace.cards.length}
            </div>
          </div>
        </div>
      </section>

      {/* Quick Links & Controls */}
      <section className="settings-list">
        <button
          type="button"
          onClick={() => update((current) => ({ ...current, reminders: !current.reminders }))}
        >
          <Bell aria-hidden="true" />
          <div>
            <strong>Task reminders</strong>
            <small>{workspace.reminders ? "Daily task reminders enabled" : "Reminders turned off"}</small>
          </div>
          <em>{workspace.reminders ? "On" : "Off"}</em>
        </button>
        <button type="button" onClick={() => setPrivacyOpen(true)}>
          <ShieldCheck aria-hidden="true" />
          <div>
            <strong>Privacy &amp; storage</strong>
            <small>See how your study data is stored</small>
          </div>
          <ChevronRight className="w-4 h-4 text-slate-400" aria-hidden="true" />
        </button>
      </section>

      {privacyOpen && (
        <Modal title="Privacy & storage" onClose={() => setPrivacyOpen(false)}>
          <p className="text-sm text-slate-600 leading-relaxed">
            Your account, pet, and documents are stored privately on the server. Only you can download your files. AI tools send the chosen document or lesson text to Gemini when you request them.
          </p>
          <p className="text-sm text-slate-600 leading-relaxed">
            Flashcards, learning reviews, earned coins, and cosmetics are saved to your account. Pet care and older device-only materials remain local.
          </p>
          <div className="dialog-actions">
            <Link
              className="secondary-button no-underline"
              to="/settings?section=privacy"
              onClick={() => setPrivacyOpen(false)}
            >
              Open Privacy &amp; Data
            </Link>
          </div>
        </Modal>
      )}
    </div>
  );
}
