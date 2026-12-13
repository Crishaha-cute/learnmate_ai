import { useEffect, useState, type FormEvent } from "react";
import {
  CheckCircle2,
  KeyRound,
  RefreshCw,
  ScanFace,
  ShieldAlert,
  ShieldCheck,
  Trash2,
} from "lucide-react";
import { FaceCameraModal } from "./FaceCameraModal";
import { Modal } from "./Modal";
import { useAuth } from "../hooks/useAuth";
import { ApiError } from "../services/api";
import {
  deleteFaceProfile,
  getFaceRegisterChallenge,
  getFaceStatus,
  isCameraSupported,
  registerFaceProfile,
} from "../services/faceAuth";
import { toast } from "../services/toast";
import type { FaceAuthStatus, FaceLivenessProof, LivenessStep } from "../types/faceAuth";

function formatDate(iso: string | null): string {
  if (!iso) return "—";
  try {
    return new Intl.DateTimeFormat(undefined, {
      month: "short",
      day: "numeric",
      year: "numeric",
      hour: "numeric",
      minute: "2-digit",
    }).format(new Date(iso));
  } catch {
    return iso;
  }
}

function apiErrorMessage(err: unknown): string {
  if (err instanceof ApiError) {
    const fieldMessages = Object.values(err.errors).flat();
    if (fieldMessages.length > 0) return fieldMessages[0];
    return err.message;
  }
  return err instanceof Error ? err.message : "Something went wrong. Please try again.";
}

export function FaceLoginSettings() {
  const { user, isAuthenticated } = useAuth();
  const cameraSupported = isCameraSupported();

  const [faceStatus, setFaceStatus] = useState<FaceAuthStatus | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState("");
  const [banner, setBanner] = useState<{ type: "ok" | "err"; text: string } | null>(null);

  // Consent modal before opening camera
  const [consentOpen, setConsentOpen] = useState(false);
  const [consentChecked, setConsentChecked] = useState(false);
  const [challengeLoading, setChallengeLoading] = useState(false);

  // Live camera modal state
  const [cameraChallenge, setCameraChallenge] = useState<{
    token: string;
    steps: LivenessStep[];
  } | null>(null);
  const [registerSubmitting, setRegisterSubmitting] = useState(false);
  const [registerServerError, setRegisterServerError] = useState("");

  // Remove confirmation modal (requires reauthentication)
  const [removeOpen, setRemoveOpen] = useState(false);
  const [reauthValue, setReauthValue] = useState("");
  const [removeBusy, setRemoveBusy] = useState(false);
  const [removeError, setRemoveError] = useState("");

  useEffect(() => {
    let active = true;
    void getFaceStatus()
      .then((res) => {
        if (!active) return;
        setFaceStatus(res.data);
        setLoadError("");
      })
      .catch((err: unknown) => {
        if (active) setLoadError(apiErrorMessage(err));
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  const openConsentModal = () => {
    if (!isAuthenticated) {
      toast.error("Please sign in first to register your face.");
      return;
    }
    if (!cameraSupported) {
      const msg = "Camera access is unavailable in this browser or requires HTTPS.";
      setBanner({ type: "err", text: msg });
      toast.error(msg);
      return;
    }
    setConsentChecked(false);
    setBanner(null);
    setConsentOpen(true);
  };

  const startCameraRegistration = async () => {
    if (!consentChecked || challengeLoading) return;
    setChallengeLoading(true);
    setRegisterServerError("");
    try {
      const res = await getFaceRegisterChallenge();
      setConsentOpen(false);
      setCameraChallenge({
        token: res.data.challenge_token,
        steps: res.data.liveness_steps,
      });
    } catch (err) {
      toast.error(apiErrorMessage(err));
    } finally {
      setChallengeLoading(false);
    }
  };

  const handleFaceCaptured = async (result: {
    embedding: number[];
    liveness: FaceLivenessProof;
  }) => {
    if (!cameraChallenge || registerSubmitting) return;
    setRegisterSubmitting(true);
    setRegisterServerError("");
    try {
      const res = await registerFaceProfile({
        challenge_token: cameraChallenge.token,
        consent: true,
        embedding: result.embedding,
        liveness: result.liveness,
      });
      setFaceStatus(res.data);
      setCameraChallenge(null);
      setBanner({
        type: "ok",
        text: "Face Recognition Login registered! Your encrypted facial template is saved securely.",
      });
      toast.success(res.message);
    } catch (err) {
      const msg = apiErrorMessage(err);
      setRegisterServerError(msg);
      toast.error(msg);
    } finally {
      setRegisterSubmitting(false);
    }
  };

  const handleRemoveConfirm = async (event: FormEvent) => {
    event.preventDefault();
    if (removeBusy) return;
    const hasPassword = faceStatus?.has_password ?? true;
    if (!reauthValue.trim()) {
      setRemoveError(
        hasPassword
          ? "Enter your current password to remove your registered face."
          : "Enter your account email to remove your registered face.",
      );
      return;
    }

    setRemoveBusy(true);
    setRemoveError("");
    try {
      const res = await deleteFaceProfile(
        hasPassword ? { password: reauthValue } : { confirm_email: reauthValue.trim() },
      );
      setFaceStatus(res.data);
      setRemoveOpen(false);
      setReauthValue("");
      setBanner({ type: "ok", text: "Registered facial data permanently deleted." });
      toast.success(res.message);
    } catch (err) {
      const msg = apiErrorMessage(err);
      setRemoveError(msg);
      toast.error(msg);
    } finally {
      setRemoveBusy(false);
    }
  };

  const registered = faceStatus?.registered ?? false;
  const hasPassword = faceStatus?.has_password ?? true;

  return (
    <section
      className="rounded-2xl border border-violet-100 bg-white p-4 sm:p-6 shadow-sm space-y-4"
      aria-labelledby="face-recognition-heading"
    >
      <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3">
        <div className="flex items-start gap-3">
          <div className="w-10 h-10 rounded-xl bg-violet-100 text-violet-700 grid place-items-center shrink-0">
            <ScanFace className="w-5 h-5" aria-hidden="true" />
          </div>
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <h2 id="face-recognition-heading" className="m-0 text-base font-bold text-slate-900">
                Account Settings · Security · Face Recognition Login
              </h2>
              <span
                className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-[11px] font-bold border ${
                  registered
                    ? "bg-emerald-50 text-emerald-700 border-emerald-200"
                    : "bg-slate-100 text-slate-700 border-slate-200"
                }`}
              >
                {loading ? "Checking…" : registered ? "Registered" : "Not Registered"}
              </span>
            </div>
            <p className="m-0 mt-1 text-xs sm:text-sm text-slate-600 leading-relaxed">
              Sign in with your camera using encrypted facial embeddings and live head-turn liveness verification. Raw facial photographs are never stored.
            </p>
          </div>
        </div>
      </div>

      {!cameraSupported && (
        <div className="rounded-xl border border-amber-200 bg-amber-50 p-3 text-xs sm:text-sm text-amber-900 flex items-start gap-2">
          <ShieldAlert className="w-4 h-4 mt-0.5 shrink-0" aria-hidden="true" />
          <span>
            Camera access is unavailable in this browser or requires a secure HTTPS connection (or localhost).
          </span>
        </div>
      )}

      {banner && (
        <div
          className={`rounded-xl border p-3 text-xs sm:text-sm flex items-start gap-2 ${
            banner.type === "ok"
              ? "border-emerald-200 bg-emerald-50 text-emerald-800"
              : "border-rose-200 bg-rose-50 text-rose-800"
          }`}
          role="status"
        >
          {banner.type === "ok" ? (
            <CheckCircle2 className="w-4 h-4 mt-0.5 shrink-0" aria-hidden="true" />
          ) : (
            <ShieldAlert className="w-4 h-4 mt-0.5 shrink-0" aria-hidden="true" />
          )}
          <span>{banner.text}</span>
        </div>
      )}

      {loadError && (
        <p className="form-error m-0" role="alert">
          {loadError}
        </p>
      )}

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
        <div className="rounded-xl border border-slate-100 bg-slate-50/70 p-3">
          <div className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">
            Face Registration Status
          </div>
          <div className="text-sm font-bold text-slate-900 mt-1">
            {loading ? "Checking…" : registered ? "Active (Encrypted Template)" : "Not Registered"}
          </div>
        </div>
        <div className="rounded-xl border border-slate-100 bg-slate-50/70 p-3">
          <div className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">
            Last Registration Date
          </div>
          <div className="text-sm font-semibold text-slate-900 mt-1">
            {registered ? formatDate(faceStatus?.updated_at ?? faceStatus?.created_at ?? null) : "—"}
          </div>
        </div>
      </div>

      <div className="flex flex-nowrap items-center gap-2">
        <button
          type="button"
          className="primary-button compact !min-h-[42px] !px-3 sm:!px-4 text-xs sm:text-sm flex-1 sm:flex-initial inline-flex items-center justify-center gap-1.5 whitespace-nowrap"
          disabled={loading || challengeLoading}
          onClick={openConsentModal}
        >
          {registered ? (
            <RefreshCw className="w-4 h-4 shrink-0" aria-hidden="true" />
          ) : (
            <ScanFace className="w-4 h-4 shrink-0" aria-hidden="true" />
          )}
          <span>{registered ? "Update Face" : "Register My Face"}</span>
        </button>

        {registered && (
          <button
            type="button"
            className="secondary-button danger-text compact !min-h-[42px] !px-3 sm:!px-4 text-xs sm:text-sm flex-1 sm:flex-initial inline-flex items-center justify-center gap-1.5 whitespace-nowrap"
            disabled={loading || removeBusy}
            onClick={() => {
              setReauthValue("");
              setRemoveError("");
              setRemoveOpen(true);
            }}
          >
            <Trash2 className="w-4 h-4 shrink-0" aria-hidden="true" />
            <span>Remove Face</span>
          </button>
        )}
      </div>

      {/* Explicit Biometric Consent Modal */}
      {consentOpen && (
        <Modal
          title={registered ? "Update Face Registration" : "Register My Face"}
          animated
          onClose={() => !challengeLoading && setConsentOpen(false)}
        >
          <div className="space-y-4">
            <div className="rounded-xl border border-violet-100 bg-violet-50/60 p-3.5 text-xs sm:text-sm text-slate-700 space-y-2 leading-relaxed">
              <div className="font-bold text-slate-900 flex items-center gap-1.5">
                <ShieldCheck className="w-4 h-4 text-violet-600" aria-hidden="true" />
                <span>Biometric Consent &amp; Privacy Notice</span>
              </div>
              <p className="m-0">
                Your camera will verify liveness and extract a mathematical 128-number facial embedding for{" "}
                <strong>{user?.email}</strong>. Raw facial photos are not stored; only an encrypted template is saved on the server.
              </p>
              <p className="m-0">
                You can remove your facial data anytime from Profile Settings.
              </p>
            </div>

            <label className="flex items-start gap-2.5 text-xs sm:text-sm text-slate-700 cursor-pointer">
              <input
                type="checkbox"
                className="mt-0.5 w-4 h-4 accent-violet-600 shrink-0"
                checked={consentChecked}
                onChange={(e) => setConsentChecked(e.target.checked)}
              />
              <span>
                I consent to LearnMate AI processing and storing my encrypted facial embedding for Face Recognition Login.
              </span>
            </label>

            <div className="flex flex-nowrap items-center justify-end gap-2.5 pt-2">
              <button
                type="button"
                className="secondary-button compact flex-1 sm:flex-initial whitespace-nowrap"
                disabled={challengeLoading}
                onClick={() => setConsentOpen(false)}
              >
                Cancel
              </button>
              <button
                type="button"
                className="primary-button compact flex-1 sm:flex-initial whitespace-nowrap inline-flex items-center justify-center gap-1.5"
                disabled={!consentChecked || challengeLoading}
                onClick={() => void startCameraRegistration()}
              >
                <ScanFace className="w-4 h-4 shrink-0" aria-hidden="true" />
                <span>{challengeLoading ? "Preparing…" : "Continue to Camera"}</span>
              </button>
            </div>
          </div>
        </Modal>
      )}

      {/* Live Camera Registration & Liveness Modal */}
      {cameraChallenge && (
        <FaceCameraModal
          title={registered ? "Update Face Scan" : "Face Registration Scan"}
          subtitle="Position your face inside the oval and follow the live liveness prompts."
          livenessSteps={cameraChallenge.steps}
          submitting={registerSubmitting}
          serverError={registerServerError}
          onComplete={handleFaceCaptured}
          onCancel={() => {
            if (!registerSubmitting) setCameraChallenge(null);
          }}
        />
      )}

      {/* Reauthentication Modal before deleting biometric data */}
      {removeOpen && (
        <Modal
          title="Remove Registered Face?"
          onClose={() => !removeBusy && setRemoveOpen(false)}
        >
          <form className="standard-form space-y-4" onSubmit={(e) => void handleRemoveConfirm(e)}>
            <p className="m-0 text-sm text-slate-600 leading-relaxed">
              This permanently deletes your encrypted facial template. You can still sign in with your email and password.
            </p>

            <label className="block space-y-1">
              <span className="text-xs font-semibold text-slate-700 flex items-center gap-1.5">
                <KeyRound className="w-3.5 h-3.5 text-violet-600" aria-hidden="true" />
                {hasPassword ? "Confirm your current password" : "Confirm your account email"}
              </span>
              <input
                type={hasPassword ? "password" : "email"}
                required
                value={reauthValue}
                disabled={removeBusy}
                onChange={(e) => setReauthValue(e.target.value)}
                placeholder={hasPassword ? "Enter your password" : user?.email ?? "you@example.com"}
                className="w-full px-3 py-2.5 rounded-xl border border-slate-200 text-sm focus:outline-none focus:ring-2 focus:ring-violet-500"
              />
            </label>

            {removeError && (
              <p className="form-error m-0" role="alert">
                {removeError}
              </p>
            )}

            <div className="flex flex-nowrap items-center justify-end gap-2.5 pt-2">
              <button
                type="button"
                className="secondary-button compact flex-1 sm:flex-initial whitespace-nowrap"
                disabled={removeBusy}
                onClick={() => setRemoveOpen(false)}
              >
                Cancel
              </button>
              <button
                type="submit"
                className="primary-button compact flex-1 sm:flex-initial whitespace-nowrap"
                disabled={removeBusy}
              >
                <span>{removeBusy ? "Removing…" : "Remove Facial Data"}</span>
              </button>
            </div>
          </form>
        </Modal>
      )}
    </section>
  );
}
