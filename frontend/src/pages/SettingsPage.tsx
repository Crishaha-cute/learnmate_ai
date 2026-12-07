import { useState } from "react";
import { Link, useNavigate, useSearchParams } from "react-router-dom";
import {
  Bell,
  CheckCircle2,
  Download,
  LogOut,
  ShieldCheck,
  Trash2,
  UserRound,
} from "lucide-react";
import { Modal } from "../components/Modal";
import { EmailVerificationNotice } from "./RecoveryPages";
import { useAuth } from "../hooks/useAuth";
import { useDemo } from "../hooks/useDemo";
import { useWorkspace } from "../hooks/useWorkspace";
import { emptyWorkspace, legacyMaterials } from "../services/workspace";
import { getMaterial, listMaterials } from "../services/library";
import { dailyTaskDefinitions } from "../services/dailyTasks";
import { toast } from "../services/toast";
import type { StudyMaterial } from "../types/library";

type Section = "account" | "notifications" | "privacy";

export function SettingsPage() {
  const [params, setParams] = useSearchParams();
  const sectionParam = params.get("section");
  const activeSection: Section =
    sectionParam === "notifications" || sectionParam === "privacy"
      ? sectionParam
      : "account";

  const { user, logout } = useAuth();
  const { profile, resetDemo } = useDemo();
  const { workspace, update } = useWorkspace();
  const navigate = useNavigate();

  const [signingOut, setSigningOut] = useState(false);
  const [busy, setBusy] = useState(false);
  const [clearConfirmOpen, setClearConfirmOpen] = useState(false);
  const [status, setStatus] = useState<{ type: "ok" | "err"; text: string } | null>(null);

  const setSection = (next: Section) => {
    setStatus(null);
    if (next === "account") params.delete("section");
    else params.set("section", next);
    setParams(params, { replace: true });
  };

  const signOut = async () => {
    if (signingOut) return;
    setSigningOut(true);
    try {
      await logout();
      navigate("/login");
    } catch (err) {
      const msg = err instanceof Error ? err.message : "Could not sign out.";
      setStatus({ type: "err", text: msg });
      toast.error(msg);
    } finally {
      setSigningOut(false);
    }
  };

  const exportData = async () => {
    if (busy) return;
    setBusy(true);
    setStatus(null);
    try {
      const materials: StudyMaterial[] = [];
      let page = 1;
      let lastPage = 1;
      do {
        const response = await listMaterials({ page });
        lastPage = response.meta.last_page;
        const details = await Promise.all(response.data.map((item) => getMaterial(item.id)));
        materials.push(...details.map((item) => item.data));
        page++;
      } while (page <= lastPage);

      const payload = {
        exportedAt: new Date().toISOString(),
        profile,
        workspace: { ...workspace, materials: [] },
        materials,
        legacyMaterials: legacyMaterials(profile.email),
      };
      const url = URL.createObjectURL(
        new Blob([JSON.stringify(payload, null, 2)], { type: "application/json" })
      );
      const link = document.createElement("a");
      link.href = url;
      link.download = "learnmate-study-data.json";
      link.click();
      window.setTimeout(() => URL.revokeObjectURL(url), 1000);

      const msg = "Study data exported. Uploaded document files can be downloaded separately.";
      setStatus({ type: "ok", text: msg });
      toast.success("Study data exported.");
    } catch (err) {
      const msg = err instanceof Error ? err.message : "Could not export your study data.";
      setStatus({ type: "err", text: msg });
      toast.error(msg);
    } finally {
      setBusy(false);
    }
  };

  const confirmClearData = () => {
    if (busy) return;
    setBusy(true);
    if (update(() => emptyWorkspace())) {
      resetDemo();
      setClearConfirmOpen(false);
      toast.success("Device data cleared.");
      navigate("/dashboard", { replace: true });
    }
    setBusy(false);
  };

  const sections: Array<{ id: Section; label: string; icon: typeof UserRound }> = [
    { id: "account", label: "Account", icon: UserRound },
    { id: "notifications", label: "Notifications", icon: Bell },
    { id: "privacy", label: "Privacy & Data", icon: ShieldCheck },
  ];

  const totalDailyCoins = dailyTaskDefinitions.reduce((total, task) => total + task.coins, 0);

  return (
    <div className="page feature-page max-w-[960px] space-y-5">
      <header className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="text-xs font-semibold uppercase tracking-wide text-violet-700 m-0">
            Preferences
          </p>
          <h1 className="m-0 mt-0.5 text-2xl sm:text-3xl font-bold tracking-tight text-slate-900">
            Settings
          </h1>
          <p className="text-sm text-slate-500 mt-1 mb-0">
            Manage your account, study reminders, and privacy controls.
          </p>
        </div>
        <Link
          to="/profile"
          className="secondary-button compact !min-h-[38px] !px-3 inline-flex items-center gap-1.5 shrink-0 no-underline text-xs sm:text-sm"
        >
          <UserRound className="w-4 h-4 shrink-0" aria-hidden="true" />
          <span>Profile</span>
        </Link>
      </header>

      {status && (
        <p
          className={`m-0 text-sm rounded-xl px-3.5 py-2.5 ${
            status.type === "ok"
              ? "bg-emerald-50 text-emerald-800 border border-emerald-200"
              : "bg-rose-50 text-rose-800 border border-rose-200"
          }`}
          role="status"
        >
          {status.text}
        </p>
      )}

      <div className="grid grid-cols-1 md:grid-cols-[220px_minmax(0,1fr)] gap-5 items-start">
        {/* Section Navigation */}
        <nav
          className="flex flex-wrap md:flex-col gap-1.5 p-1.5 rounded-2xl border border-violet-100 bg-white shadow-sm"
          aria-label="Settings sections"
        >
          {sections.map(({ id, label, icon: Icon }) => {
            const isActive = activeSection === id;
            return (
              <button
                key={id}
                type="button"
                onClick={() => setSection(id)}
                aria-current={isActive ? "page" : undefined}
                className={`flex-1 md:flex-none min-w-0 min-h-[40px] px-3 py-2 rounded-xl text-xs sm:text-sm font-semibold flex items-center justify-center md:justify-start gap-2 border-0 cursor-pointer transition ${
                  isActive
                    ? "bg-violet-600 text-white shadow-sm"
                    : "bg-transparent text-slate-600 hover:bg-violet-50 hover:text-violet-800"
                }`}
              >
                <Icon className="w-4 h-4 shrink-0" aria-hidden="true" />
                <span className="truncate">{label}</span>
              </button>
            );
          })}
        </nav>

        {/* Active Section Panel */}
        <div className="min-w-0 space-y-4">
          {activeSection === "account" && (
            <>
              <EmailVerificationNotice />
              <section className="rounded-2xl border border-violet-100 bg-white p-4 sm:p-6 shadow-sm space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <h2 className="m-0 text-base font-bold text-slate-900">Account Details</h2>
                    <p className="m-0 mt-0.5 text-xs sm:text-sm text-slate-500">
                      Your LearnMate AI identity and verification status.
                    </p>
                  </div>
                  <Link
                    to="/profile"
                    className="secondary-button compact !min-h-[38px] no-underline text-xs sm:text-sm"
                  >
                    Edit Profile
                  </Link>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-2 border-t border-slate-100">
                  <div className="rounded-xl border border-slate-100 bg-slate-50/60 p-3">
                    <div className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">
                      Full name
                    </div>
                    <div className="text-sm font-semibold text-slate-900 mt-1 break-words">
                      {profile.fullName || "—"}
                    </div>
                  </div>
                  <div className="rounded-xl border border-slate-100 bg-slate-50/60 p-3">
                    <div className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">
                      Email address
                    </div>
                    <div className="text-sm font-semibold text-slate-900 mt-1 break-all">
                      {profile.email || "—"}
                    </div>
                  </div>
                </div>

                <div className="flex items-center justify-between gap-3 rounded-xl border border-slate-100 bg-slate-50/60 p-3">
                  <div>
                    <div className="text-xs font-semibold text-slate-700">Email verification</div>
                    <div className="text-xs text-slate-500 mt-0.5">
                      {user?.email_verified_at
                        ? "Your email address is verified."
                        : "Verify your email using the banner above."}
                    </div>
                  </div>
                  {user?.email_verified_at && (
                    <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-emerald-50 text-emerald-700 text-xs font-semibold shrink-0">
                      <CheckCircle2 className="w-3.5 h-3.5" aria-hidden="true" />
                      Verified
                    </span>
                  )}
                </div>
              </section>

              <section className="rounded-2xl border border-violet-100 bg-white p-4 sm:p-6 shadow-sm flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div>
                  <h2 className="m-0 text-base font-bold text-slate-900">Session</h2>
                  <p className="m-0 mt-0.5 text-xs sm:text-sm text-slate-500">
                    Sign out of your account on this device.
                  </p>
                </div>
                <button
                  type="button"
                  className="secondary-button w-full sm:w-auto min-h-[42px] inline-flex items-center justify-center gap-2 shrink-0"
                  disabled={signingOut}
                  onClick={() => void signOut()}
                >
                  <LogOut className="w-4 h-4" aria-hidden="true" />
                  <span>{signingOut ? "Signing out…" : "Sign out"}</span>
                </button>
              </section>
            </>
          )}

          {activeSection === "notifications" && (
            <section className="rounded-2xl border border-violet-100 bg-white p-4 sm:p-6 shadow-sm space-y-4">
              <div>
                <h2 className="m-0 text-base font-bold text-slate-900">
                  Study &amp; Task Reminders
                </h2>
                <p className="m-0 mt-0.5 text-xs sm:text-sm text-slate-500">
                  Control daily task reminders and review your daily reward goals.
                </p>
              </div>

              <label className="flex items-start justify-between gap-4 rounded-xl border border-slate-200 p-3.5 cursor-pointer hover:border-violet-300 transition">
                <div className="min-w-0">
                  <div className="text-sm font-semibold text-slate-900">Task reminders</div>
                  <div className="text-xs text-slate-500 mt-0.5">
                    Show daily task reminders to help maintain your study streak.
                  </div>
                </div>
                <input
                  type="checkbox"
                  className="mt-1 w-4 h-4 accent-violet-600 shrink-0"
                  checked={workspace.reminders}
                  onChange={(event) => {
                    const checked = event.target.checked;
                    update((current) => ({ ...current, reminders: checked }));
                    toast.success(checked ? "Task reminders enabled." : "Task reminders turned off.");
                  }}
                />
              </label>

              <div className="rounded-xl border border-violet-100 bg-violet-50/50 p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div>
                  <div className="text-sm font-semibold text-slate-900">Daily tasks</div>
                  <div className="text-xs text-slate-600 mt-0.5">
                    {dailyTaskDefinitions.length} tasks / {totalDailyCoins} coins available daily through verified tasks.
                  </div>
                </div>
                <Link
                  to="/dashboard#daily-tasks"
                  className="secondary-button compact !min-h-[38px] no-underline text-xs sm:text-sm shrink-0"
                >
                  View Tasks
                </Link>
              </div>
            </section>
          )}

          {activeSection === "privacy" && (
            <>
              <section className="rounded-2xl border border-violet-100 bg-white p-4 sm:p-6 shadow-sm space-y-4">
                <div>
                  <h2 className="m-0 text-base font-bold text-slate-900">Privacy &amp; Storage</h2>
                  <p className="m-0 mt-1 text-xs sm:text-sm text-slate-600 leading-relaxed">
                    Your account, pet, library, flashcards, learning reviews, coins, and cosmetics are saved privately on the server. AI tools send only the selected document or lesson text to Gemini when requested.
                  </p>
                </div>

                <div className="rounded-xl border border-slate-200 p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div>
                    <div className="text-sm font-semibold text-slate-900">Export study data</div>
                    <div className="text-xs text-slate-500 mt-0.5">
                      Download your profile, materials metadata, and flashcards as JSON.
                    </div>
                  </div>
                  <button
                    type="button"
                    className="secondary-button w-full sm:w-auto min-h-[42px] inline-flex items-center justify-center gap-2 shrink-0"
                    disabled={busy}
                    onClick={() => void exportData()}
                  >
                    <Download className="w-4 h-4" aria-hidden="true" />
                    <span>{busy ? "Exporting…" : "Export JSON"}</span>
                  </button>
                </div>
              </section>

              <section className="rounded-2xl border border-rose-200 bg-rose-50/40 p-4 sm:p-6 space-y-3">
                <div>
                  <h2 className="m-0 text-base font-bold text-rose-900">Clear Device Data</h2>
                  <p className="m-0 mt-1 text-xs sm:text-sm text-rose-700 leading-relaxed">
                    Removes local preferences and legacy browser-only cache on this device. Your server account, pet, and private library remain safe.
                  </p>
                </div>
                <button
                  type="button"
                  className="secondary-button danger-text w-full sm:w-auto min-h-[42px] inline-flex items-center justify-center gap-2"
                  disabled={busy}
                  onClick={() => setClearConfirmOpen(true)}
                >
                  <Trash2 className="w-4 h-4" aria-hidden="true" />
                  <span>{busy ? "Clearing…" : "Clear device data"}</span>
                </button>
              </section>
            </>
          )}
        </div>
      </div>

      {clearConfirmOpen && (
        <Modal
          title="Clear device data?"
          onClose={() => !busy && setClearConfirmOpen(false)}
        >
          <p className="text-sm text-slate-600 leading-relaxed">
            This clears local preferences, unsynced flashcards, and cached review history on this device. Your server account, pet, and private library will remain intact.
          </p>
          <div className="dialog-actions">
            <button
              type="button"
              className="secondary-button"
              disabled={busy}
              onClick={() => setClearConfirmOpen(false)}
            >
              Cancel
            </button>
            <button
              type="button"
              className="primary-button"
              disabled={busy}
              onClick={confirmClearData}
            >
              {busy ? "Clearing…" : "Clear device data"}
            </button>
          </div>
        </Modal>
      )}
    </div>
  );
}
