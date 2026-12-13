import { useEffect, useState, type FormEvent } from "react";
import {
  Check,
  CheckCircle2,
  KeyRound,
  Pencil,
  Plus,
  ScanFace,
  ShieldAlert,
  ShieldCheck,
  Smartphone,
  Trash2,
  X,
} from "lucide-react";
import { Modal } from "./Modal";
import { useAuth } from "../hooks/useAuth";
import { ApiError } from "../services/api";
import {
  deletePasskey,
  isWebAuthnSupported,
  listPasskeys,
  registerPasskey,
  renamePasskey,
} from "../services/passkeys";
import { toast } from "../services/toast";
import type { FaceLoginStatus, PasskeyDevice, PasskeyReauthPayload } from "../types/passkey";

function formatDate(iso: string | null): string {
  if (!iso) return "Never used yet";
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

const STATUS_META: Record<
  FaceLoginStatus,
  { label: string; className: string }
> = {
  not_registered: {
    label: "Not Registered",
    className: "bg-slate-100 text-slate-700 border-slate-200",
  },
  setting_up: {
    label: "Setting Up",
    className: "bg-amber-50 text-amber-800 border-amber-200",
  },
  successfully_registered: {
    label: "Successfully Registered",
    className: "bg-emerald-50 text-emerald-700 border-emerald-200",
  },
  authentication_available: {
    label: "Authentication Available",
    className: "bg-violet-50 text-violet-700 border-violet-200",
  },
  authentication_failed: {
    label: "Authentication Failed",
    className: "bg-rose-50 text-rose-700 border-rose-200",
  },
};

export function FaceLoginSettings() {
  const { user, isAuthenticated } = useAuth();
  const webAuthnSupported = isWebAuthnSupported();

  const [passkeys, setPasskeys] = useState<PasskeyDevice[]>([]);
  const [hasPassword, setHasPassword] = useState(true);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState("");
  const [status, setStatus] = useState<FaceLoginStatus>("not_registered");
  const [statusMessage, setStatusMessage] = useState("");

  // Registration modal
  const [registerOpen, setRegisterOpen] = useState(false);
  const [deviceName, setDeviceName] = useState("");
  const [reauthValue, setReauthValue] = useState("");
  const [registerBusy, setRegisterBusy] = useState(false);
  const [registerError, setRegisterError] = useState("");

  // Rename state
  const [editingId, setEditingId] = useState<number | null>(null);
  const [editingName, setEditingName] = useState("");
  const [renameBusy, setRenameBusy] = useState(false);

  // Remove / Disable reauth modal
  const [removeTarget, setRemoveTarget] = useState<PasskeyDevice | "all" | null>(null);
  const [removeReauth, setRemoveReauth] = useState("");
  const [removeBusy, setRemoveBusy] = useState(false);
  const [removeError, setRemoveError] = useState("");

  useEffect(() => {
    let active = true;
    void listPasskeys()
      .then((res) => {
        if (!active) return;
        setPasskeys(res.data.passkeys);
        setHasPassword(res.data.has_password);
        setStatus(res.data.passkeys.length > 0 ? "authentication_available" : "not_registered");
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

  const openRegisterModal = () => {
    if (!isAuthenticated) {
      toast.error("Please sign in first to register Face Login.");
      return;
    }
    if (!webAuthnSupported) {
      const msg = "This browser or device does not support Face Login.";
      setStatus("authentication_failed");
      setStatusMessage(msg);
      toast.error(msg);
      return;
    }
    setDeviceName("");
    setReauthValue("");
    setRegisterError("");
    setRegisterOpen(true);
  };

  const buildReauthPayload = (value: string): PasskeyReauthPayload =>
    hasPassword ? { password: value } : { confirm_email: value.trim() };

  const handleRegisterSubmit = async (event: FormEvent) => {
    event.preventDefault();
    if (registerBusy) return;
    if (!reauthValue.trim()) {
      setRegisterError(
        hasPassword
          ? "Enter your account password to confirm your identity."
          : "Enter your account email address to confirm your identity.",
      );
      return;
    }

    setRegisterBusy(true);
    setRegisterError("");
    setStatus("setting_up");
    setStatusMessage("Follow your device's Face Login prompt to register…");

    try {
      const result = await registerPasskey(buildReauthPayload(reauthValue), deviceName);
      setPasskeys((prev) => [result.passkey, ...prev]);
      setStatus("successfully_registered");
      setStatusMessage("Face Login registered and ready for sign-in.");
      setRegisterOpen(false);
      toast.success(result.message);
    } catch (err) {
      const msg = apiErrorMessage(err);
      setRegisterError(msg);
      setStatus("authentication_failed");
      setStatusMessage(msg);
      toast.error(msg);
    } finally {
      setRegisterBusy(false);
    }
  };

  const handleRenameSubmit = async (id: number) => {
    const clean = editingName.trim();
    if (!clean || renameBusy) return;
    setRenameBusy(true);
    try {
      const res = await renamePasskey(id, clean);
      setPasskeys((prev) => prev.map((p) => (p.id === id ? res.data.passkey : p)));
      setEditingId(null);
      toast.success("Face Login device renamed.");
    } catch (err) {
      toast.error(apiErrorMessage(err));
    } finally {
      setRenameBusy(false);
    }
  };

  const openRemoveModal = (target: PasskeyDevice | "all") => {
    setRemoveTarget(target);
    setRemoveReauth("");
    setRemoveError("");
  };

  const handleRemoveConfirm = async (event: FormEvent) => {
    event.preventDefault();
    if (!removeTarget || removeBusy) return;
    if (!removeReauth.trim()) {
      setRemoveError(
        hasPassword
          ? "Confirm your current password to remove this passkey."
          : "Confirm your account email to remove this passkey.",
      );
      return;
    }

    setRemoveBusy(true);
    setRemoveError("");
    const reauth = buildReauthPayload(removeReauth);

    try {
      if (removeTarget === "all") {
        for (const device of passkeys) {
          await deletePasskey(device.id, reauth);
        }
        setPasskeys([]);
        setStatus("not_registered");
        setStatusMessage("Face Login disabled for this account.");
        toast.success("Face Login disabled.");
      } else {
        await deletePasskey(removeTarget.id, reauth);
        const remaining = passkeys.filter((p) => p.id !== removeTarget.id);
        setPasskeys(remaining);
        setStatus(remaining.length > 0 ? "authentication_available" : "not_registered");
        setStatusMessage(
          remaining.length > 0
            ? "Device removed. Remaining Face Login devices are still active."
            : "All Face Login devices removed.",
        );
        toast.success("Registered device removed.");
      }
      setRemoveTarget(null);
    } catch (err) {
      const msg = apiErrorMessage(err);
      setRemoveError(msg);
      toast.error(msg);
    } finally {
      setRemoveBusy(false);
    }
  };

  const badge = STATUS_META[status];
  const latestPasskey = passkeys[0] ?? null;
  const lastUsedAt = passkeys
    .map((p) => p.last_used_at)
    .filter((d): d is string => Boolean(d))
    .sort()
    .reverse()[0] ?? null;

  return (
    <section
      className="rounded-2xl border border-violet-100 bg-white p-4 sm:p-6 shadow-sm space-y-4"
      aria-labelledby="face-login-heading"
    >
      <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3">
        <div className="flex items-start gap-3">
          <div className="w-10 h-10 rounded-xl bg-violet-100 text-violet-700 grid place-items-center shrink-0">
            <ScanFace className="w-5 h-5" aria-hidden="true" />
          </div>
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <h2 id="face-login-heading" className="m-0 text-base font-bold text-slate-900">
                Account Settings · Security · Face Login
              </h2>
              <span
                className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-[11px] font-bold border ${badge.className}`}
              >
                {badge.label}
              </span>
            </div>
            <p className="m-0 mt-1 text-xs sm:text-sm text-slate-600 leading-relaxed">
              Sign in quickly and securely using your device&apos;s built-in Face Login (Face ID or Windows Hello Face). Your facial data never leaves your device.
            </p>
          </div>
        </div>
      </div>

      {!webAuthnSupported && (
        <div className="rounded-xl border border-amber-200 bg-amber-50 p-3 text-xs sm:text-sm text-amber-900 flex items-start gap-2">
          <ShieldAlert className="w-4 h-4 mt-0.5 shrink-0" aria-hidden="true" />
          <span>
            This browser or connection does not support Face Login. Use a modern browser over HTTPS (or localhost) to register Face Login.
          </span>
        </div>
      )}

      {statusMessage && (
        <div
          className={`rounded-xl border p-3 text-xs sm:text-sm flex items-start gap-2 ${
            status === "authentication_failed"
              ? "border-rose-200 bg-rose-50 text-rose-800"
              : "border-emerald-200 bg-emerald-50 text-emerald-800"
          }`}
          role="status"
        >
          {status === "authentication_failed" ? (
            <ShieldAlert className="w-4 h-4 mt-0.5 shrink-0" aria-hidden="true" />
          ) : (
            <CheckCircle2 className="w-4 h-4 mt-0.5 shrink-0" aria-hidden="true" />
          )}
          <span>{statusMessage}</span>
        </div>
      )}

      {loadError && (
        <p className="form-error m-0" role="alert">
          {loadError}
        </p>
      )}

      {/* Summary metrics */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
        <div className="rounded-xl border border-slate-100 bg-slate-50/70 p-3">
          <div className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">
            Registration Status
          </div>
          <div className="text-sm font-bold text-slate-900 mt-1">
            {loading ? "Checking…" : passkeys.length > 0 ? "Enabled" : "Not Registered"}
          </div>
        </div>
        <div className="rounded-xl border border-slate-100 bg-slate-50/70 p-3">
          <div className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">
            Date of Registration
          </div>
          <div className="text-sm font-semibold text-slate-900 mt-1">
            {latestPasskey ? formatDate(latestPasskey.created_at) : "—"}
          </div>
        </div>
        <div className="rounded-xl border border-slate-100 bg-slate-50/70 p-3">
          <div className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">
            Last Successful Auth
          </div>
          <div className="text-sm font-semibold text-slate-900 mt-1">
            {lastUsedAt ? formatDate(lastUsedAt) : "—"}
          </div>
        </div>
      </div>

      {/* Action Buttons */}
      <div className="flex flex-wrap items-center gap-2.5">
        <button
          type="button"
          className="primary-button compact !min-h-[42px] inline-flex items-center gap-2"
          disabled={loading || registerBusy}
          onClick={openRegisterModal}
        >
          {passkeys.length > 0 ? (
            <Plus className="w-4 h-4" aria-hidden="true" />
          ) : (
            <ScanFace className="w-4 h-4" aria-hidden="true" />
          )}
          <span>{passkeys.length > 0 ? "Add Another Device" : "Enable Face Login"}</span>
        </button>

        {passkeys.length > 0 && (
          <button
            type="button"
            className="secondary-button danger-text compact !min-h-[42px] inline-flex items-center gap-2"
            disabled={loading || removeBusy}
            onClick={() => openRemoveModal("all")}
          >
            <Trash2 className="w-4 h-4" aria-hidden="true" />
            <span>Disable Face Login</span>
          </button>
        )}
      </div>

      {/* Registered Devices List */}
      {passkeys.length > 0 && (
        <div className="space-y-2.5 pt-2 border-t border-slate-100">
          <h3 className="m-0 text-xs font-bold uppercase tracking-wider text-slate-500">
            Registered Devices ({passkeys.length})
          </h3>
          <div className="space-y-2">
            {passkeys.map((device) => (
              <div
                key={device.id}
                className="rounded-xl border border-slate-200 bg-slate-50/40 p-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
              >
                <div className="flex items-start gap-3 min-w-0">
                  <span className="w-9 h-9 rounded-lg bg-white border border-slate-200 grid place-items-center text-violet-600 shrink-0">
                    <Smartphone className="w-4 h-4" aria-hidden="true" />
                  </span>
                  <div className="min-w-0">
                    {editingId === device.id ? (
                      <form
                        className="flex items-center gap-1.5"
                        onSubmit={(e) => {
                          e.preventDefault();
                          void handleRenameSubmit(device.id);
                        }}
                      >
                        <input
                          type="text"
                          value={editingName}
                          maxLength={80}
                          onChange={(e) => setEditingName(e.target.value)}
                          className="px-2.5 py-1 text-sm rounded-lg border border-violet-300 bg-white focus:outline-none focus:ring-2 focus:ring-violet-500"
                          aria-label="Device name"
                        />
                        <button
                          type="submit"
                          className="secondary-button compact !min-h-[32px] !px-2"
                          disabled={renameBusy}
                          aria-label="Save device name"
                        >
                          <Check className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          className="secondary-button compact !min-h-[32px] !px-2"
                          onClick={() => setEditingId(null)}
                          aria-label="Cancel rename"
                        >
                          <X className="w-3.5 h-3.5" />
                        </button>
                      </form>
                    ) : (
                      <div className="text-sm font-bold text-slate-900 truncate">
                        {device.device_name}
                      </div>
                    )}
                    <div className="text-xs text-slate-500 mt-0.5 flex flex-wrap gap-x-3 gap-y-0.5">
                      <span>Registered: {formatDate(device.created_at)}</span>
                      <span>Last used: {formatDate(device.last_used_at)}</span>
                    </div>
                  </div>
                </div>

                <div className="flex items-center gap-2 shrink-0">
                  {editingId !== device.id && (
                    <button
                      type="button"
                      className="secondary-button compact !min-h-[34px] text-xs inline-flex items-center gap-1.5"
                      onClick={() => {
                        setEditingId(device.id);
                        setEditingName(device.device_name);
                      }}
                    >
                      <Pencil className="w-3.5 h-3.5" aria-hidden="true" />
                      <span>Rename</span>
                    </button>
                  )}
                  <button
                    type="button"
                    className="secondary-button danger-text compact !min-h-[34px] text-xs inline-flex items-center gap-1.5"
                    onClick={() => openRemoveModal(device)}
                  >
                    <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>Remove</span>
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Registration Modal */}
      {registerOpen && (
        <Modal
          title="Register Face Login"
          animated
          onClose={() => {
            if (!registerBusy) setRegisterOpen(false);
          }}
        >
          <form className="standard-form space-y-4" onSubmit={(e) => void handleRegisterSubmit(e)}>
            <div className="flex flex-col items-center text-center gap-2 py-2">
              <div className="w-16 h-16 rounded-2xl bg-violet-100 text-violet-700 grid place-items-center relative">
                <ScanFace className={`w-8 h-8 ${registerBusy ? "animate-pulse" : ""}`} aria-hidden="true" />
              </div>
              <p className="m-0 text-sm text-slate-600 leading-relaxed max-w-sm">
                Confirm your account {hasPassword ? "password" : "email"}, then approve your device&apos;s Face Login prompt (Face ID or Windows Hello) to link it to{" "}
                <strong>{user?.email}</strong>.
              </p>
            </div>

            <label className="block space-y-1">
              <span className="text-xs font-semibold text-slate-700">Device name (optional)</span>
              <input
                type="text"
                maxLength={80}
                value={deviceName}
                disabled={registerBusy}
                onChange={(e) => setDeviceName(e.target.value)}
                placeholder="e.g. My Laptop Windows Hello or iPhone Face ID"
                className="w-full px-3 py-2.5 rounded-xl border border-slate-200 text-sm focus:outline-none focus:ring-2 focus:ring-violet-500"
              />
            </label>

            <label className="block space-y-1">
              <span className="text-xs font-semibold text-slate-700 flex items-center gap-1.5">
                <KeyRound className="w-3.5 h-3.5 text-violet-600" aria-hidden="true" />
                {hasPassword ? "Confirm your current password" : "Confirm your account email"}
              </span>
              <input
                type={hasPassword ? "password" : "email"}
                required
                value={reauthValue}
                disabled={registerBusy}
                onChange={(e) => setReauthValue(e.target.value)}
                placeholder={hasPassword ? "Enter your LearnMate password" : user?.email ?? "you@example.com"}
                className="w-full px-3 py-2.5 rounded-xl border border-slate-200 text-sm focus:outline-none focus:ring-2 focus:ring-violet-500"
              />
            </label>

            {registerError && (
              <p className="form-error m-0" role="alert">
                {registerError}
              </p>
            )}

            <div className="dialog-actions">
              <button
                type="button"
                className="secondary-button"
                disabled={registerBusy}
                onClick={() => setRegisterOpen(false)}
              >
                Cancel
              </button>
              <button type="submit" className="primary-button" disabled={registerBusy}>
                <ShieldCheck className="w-4 h-4" aria-hidden="true" />
                <span>{registerBusy ? "Waiting for Face Login…" : "Register Face Login"}</span>
              </button>
            </div>
          </form>
        </Modal>
      )}

      {/* Remove / Disable Reauthentication Modal */}
      {removeTarget && (
        <Modal
          title={removeTarget === "all" ? "Disable Face Login?" : `Remove ${removeTarget.device_name}?`}
          onClose={() => {
            if (!removeBusy) setRemoveTarget(null);
          }}
        >
          <form className="standard-form space-y-4" onSubmit={(e) => void handleRemoveConfirm(e)}>
            <p className="m-0 text-sm text-slate-600 leading-relaxed">
              {removeTarget === "all"
                ? "This disables Face Login on all devices for your account. You can still sign in with your email and password."
                : "This device will no longer be able to sign in with Face Login until re-registered."}
            </p>

            <label className="block space-y-1">
              <span className="text-xs font-semibold text-slate-700">
                {hasPassword ? "Confirm your password" : "Confirm your account email"}
              </span>
              <input
                type={hasPassword ? "password" : "email"}
                required
                value={removeReauth}
                disabled={removeBusy}
                onChange={(e) => setRemoveReauth(e.target.value)}
                placeholder={hasPassword ? "Enter your password" : user?.email ?? "you@example.com"}
                className="w-full px-3 py-2.5 rounded-xl border border-slate-200 text-sm focus:outline-none focus:ring-2 focus:ring-violet-500"
              />
            </label>

            {removeError && (
              <p className="form-error m-0" role="alert">
                {removeError}
              </p>
            )}

            <div className="dialog-actions">
              <button
                type="button"
                className="secondary-button"
                disabled={removeBusy}
                onClick={() => setRemoveTarget(null)}
              >
                Cancel
              </button>
              <button type="submit" className="primary-button" disabled={removeBusy}>
                <span>{removeBusy ? "Removing…" : "Confirm Removal"}</span>
              </button>
            </div>
          </form>
        </Modal>
      )}
    </section>
  );
}
