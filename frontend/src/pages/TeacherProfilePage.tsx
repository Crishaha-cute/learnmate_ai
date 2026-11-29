import { useEffect, useRef, useState, type ChangeEvent, type FormEvent } from "react";
import { Camera, CheckCircle2, KeyRound, Mail, Pencil, Trash2, X } from "lucide-react";
import { Link } from "react-router-dom";
import { useAuth } from "../hooks/useAuth";
import { ApiError, apiUrl, request } from "../services/api";
import {
  deleteTeacherAvatar,
  getTeacherProfile,
  updateTeacherEmail,
  updateTeacherPassword,
  updateTeacherProfile,
  uploadTeacherAvatar,
} from "../services/teacherProfile";
import type { TeacherProfile } from "../types/teacherProfile";

const ALLOWED_IMAGE_TYPES = ["image/jpeg", "image/jpg", "image/png", "image/webp"];
const MAX_AVATAR_BYTES = 2 * 1024 * 1024;

function getInitials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return "T";
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
}

function formatDate(iso: string | null): string {
  if (!iso) return "Unknown";
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return "Unknown";
  return date.toLocaleDateString(undefined, { year: "numeric", month: "long", day: "numeric" });
}

export function TeacherProfilePage() {
  const { refreshUser } = useAuth();
  const [profile, setProfile] = useState<TeacherProfile | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState("");

  // Edit profile state
  const [editing, setEditing] = useState(false);
  const [fullName, setFullName] = useState("");
  const [displayName, setDisplayName] = useState("");
  const [professionalTitle, setProfessionalTitle] = useState("");
  const [bio, setBio] = useState("");
  const [savingProfile, setSavingProfile] = useState(false);
  const [profileStatus, setProfileStatus] = useState<{ type: "ok" | "err"; text: string } | null>(null);

  // Avatar state
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [avatarBusy, setAvatarBusy] = useState(false);
  const [avatarStatus, setAvatarStatus] = useState<{ type: "ok" | "err"; text: string } | null>(null);

  // Email change state
  const [newEmail, setNewEmail] = useState("");
  const [emailPassword, setEmailPassword] = useState("");
  const [emailBusy, setEmailBusy] = useState(false);
  const [emailStatus, setEmailStatus] = useState<{ type: "ok" | "err"; text: string } | null>(null);
  const [resendingVerify, setResendingVerify] = useState(false);

  // Password change state
  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [passwordBusy, setPasswordBusy] = useState(false);
  const [passwordStatus, setPasswordStatus] = useState<{ type: "ok" | "err"; text: string } | null>(null);

  const syncFormFromProfile = (p: TeacherProfile) => {
    setFullName(p.name);
    setDisplayName(p.display_name ?? "");
    setProfessionalTitle(p.professional_title ?? "");
    setBio(p.bio ?? "");
    setNewEmail(p.email);
  };

  useEffect(() => {
    let active = true;
    void getTeacherProfile()
      .then((res) => {
        if (!active) return;
        setProfile(res.profile);
        syncFormFromProfile(res.profile);
        setLoadError("");
      })
      .catch((err: unknown) => {
        if (!active) return;
        setLoadError(err instanceof Error ? err.message : "Could not load your teacher profile.");
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => { active = false; };
  }, []);

  useEffect(() => {
    return () => {
      if (previewUrl) URL.revokeObjectURL(previewUrl);
    };
  }, [previewUrl]);

  const firstApiError = (err: unknown, fallback: string) => {
    if (err instanceof ApiError) {
      const first = Object.values(err.errors).flat()[0];
      return first || err.message;
    }
    return err instanceof Error ? err.message : fallback;
  };

  const handleFileSelect = (event: ChangeEvent<HTMLInputElement>) => {
    setAvatarStatus(null);
    const file = event.target.files?.[0];
    if (!file) return;

    if (!ALLOWED_IMAGE_TYPES.includes(file.type)) {
      setAvatarStatus({ type: "err", text: "Please select a JPG, JPEG, PNG, or WebP image." });
      event.target.value = "";
      return;
    }
    if (file.size > MAX_AVATAR_BYTES) {
      setAvatarStatus({ type: "err", text: "Image size must not exceed 2 MB." });
      event.target.value = "";
      return;
    }

    if (previewUrl) URL.revokeObjectURL(previewUrl);
    setSelectedFile(file);
    setPreviewUrl(URL.createObjectURL(file));
  };

  const cancelPreview = () => {
    if (previewUrl) URL.revokeObjectURL(previewUrl);
    setPreviewUrl(null);
    setSelectedFile(null);
    if (fileInputRef.current) fileInputRef.current.value = "";
  };

  const handleUploadAvatar = async () => {
    if (!selectedFile || avatarBusy) return;
    setAvatarBusy(true);
    setAvatarStatus(null);
    try {
      const res = await uploadTeacherAvatar(selectedFile);
      setProfile(res.profile);
      cancelPreview();
      setAvatarStatus({ type: "ok", text: res.message || "Profile picture updated." });
      await refreshUser();
    } catch (err) {
      setAvatarStatus({ type: "err", text: firstApiError(err, "Could not upload profile picture.") });
    } finally {
      setAvatarBusy(false);
    }
  };

  const handleDeleteAvatar = async () => {
    if (avatarBusy || !profile?.avatar_url) return;
    setAvatarBusy(true);
    setAvatarStatus(null);
    try {
      const res = await deleteTeacherAvatar();
      setProfile(res.profile);
      cancelPreview();
      setAvatarStatus({ type: "ok", text: res.message || "Profile picture removed." });
      await refreshUser();
    } catch (err) {
      setAvatarStatus({ type: "err", text: firstApiError(err, "Could not remove profile picture.") });
    } finally {
      setAvatarBusy(false);
    }
  };

  const handleSaveProfile = async (event: FormEvent) => {
    event.preventDefault();
    if (savingProfile) return;
    const trimmedName = fullName.trim();
    if (!trimmedName) {
      setProfileStatus({ type: "err", text: "Full name is required." });
      return;
    }
    setSavingProfile(true);
    setProfileStatus(null);
    try {
      const res = await updateTeacherProfile({
        name: trimmedName,
        display_name: displayName.trim() || null,
        professional_title: professionalTitle.trim() || null,
        bio: bio.trim() || null,
      });
      setProfile(res.profile);
      syncFormFromProfile(res.profile);
      setEditing(false);
      setProfileStatus({ type: "ok", text: res.message || "Profile updated." });
      await refreshUser();
    } catch (err) {
      setProfileStatus({ type: "err", text: firstApiError(err, "Could not save profile changes.") });
    } finally {
      setSavingProfile(false);
    }
  };

  const handleCancelEdit = () => {
    if (profile) syncFormFromProfile(profile);
    setEditing(false);
    setProfileStatus(null);
  };

  const handleUpdateEmail = async (event: FormEvent) => {
    event.preventDefault();
    if (emailBusy || !profile) return;
    const cleanEmail = newEmail.trim().toLowerCase();
    if (!cleanEmail || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
      setEmailStatus({ type: "err", text: "Enter a valid email address." });
      return;
    }
    if (profile.has_password && !emailPassword) {
      setEmailStatus({ type: "err", text: "Enter your current password to change your email." });
      return;
    }
    setEmailBusy(true);
    setEmailStatus(null);
    try {
      const res = await updateTeacherEmail({
        email: cleanEmail,
        ...(profile.has_password ? { current_password: emailPassword } : {}),
      });
      setProfile(res.profile);
      setEmailPassword("");
      setEmailStatus({ type: "ok", text: res.message || "Email updated." });
      await refreshUser();
    } catch (err) {
      setEmailStatus({ type: "err", text: firstApiError(err, "Could not update email address.") });
    } finally {
      setEmailBusy(false);
    }
  };

  const handleResendVerification = async () => {
    if (resendingVerify) return;
    setResendingVerify(true);
    setEmailStatus(null);
    try {
      const res = await request<{ message: string }>("/api/email/verification-notification", {
        method: "POST",
        skipLoading: true,
      });
      setEmailStatus({ type: "ok", text: res.message });
    } catch (err) {
      setEmailStatus({ type: "err", text: firstApiError(err, "Could not send verification email.") });
    } finally {
      setResendingVerify(false);
    }
  };

  const handleUpdatePassword = async (event: FormEvent) => {
    event.preventDefault();
    if (passwordBusy || !profile) return;
    if (profile.has_password && !currentPassword) {
      setPasswordStatus({ type: "err", text: "Enter your current password." });
      return;
    }
    if (
      newPassword.length < 8 ||
      !/[a-z]/.test(newPassword) ||
      !/[A-Z]/.test(newPassword) ||
      !/[0-9]/.test(newPassword)
    ) {
      setPasswordStatus({
        type: "err",
        text: "New password must be at least 8 characters with uppercase, lowercase, and a number.",
      });
      return;
    }
    if (newPassword !== confirmPassword) {
      setPasswordStatus({ type: "err", text: "Passwords do not match." });
      return;
    }
    setPasswordBusy(true);
    setPasswordStatus(null);
    try {
      const res = await updateTeacherPassword({
        ...(profile.has_password ? { current_password: currentPassword } : {}),
        password: newPassword,
        password_confirmation: confirmPassword,
      });
      setCurrentPassword("");
      setNewPassword("");
      setConfirmPassword("");
      setProfile((prev) => (prev ? { ...prev, has_password: true } : prev));
      setPasswordStatus({ type: "ok", text: res.message });
    } catch (err) {
      setPasswordStatus({ type: "err", text: firstApiError(err, "Could not update password.") });
    } finally {
      setPasswordBusy(false);
    }
  };

  if (loading) {
    return (
      <div className="page feature-page">
        <div className="page-heading"><div><h1>Teacher Profile</h1></div></div>
        <section className="study-result"><p className="storage-note">Loading profile…</p></section>
      </div>
    );
  }

  if (loadError || !profile) {
    return (
      <div className="page feature-page">
        <div className="page-heading"><div><h1>Teacher Profile</h1></div></div>
        <section className="study-result">
          <p className="form-error" role="alert">{loadError || "Profile unavailable."}</p>
        </section>
      </div>
    );
  }

  const shownName = profile.display_name?.trim() || profile.name;
  const activeAvatarSrc = previewUrl ?? (profile.avatar_url ? `${apiUrl}${profile.avatar_url}` : null);

  return (
    <div className="page feature-page">
      <div className="page-heading">
        <div>
          <p>Teacher Portal</p>
          <h1>Profile</h1>
        </div>
        {!editing && (
          <button type="button" className="secondary-button" onClick={() => { setEditing(true); setProfileStatus(null); }}>
            <Pencil aria-hidden="true" />
            <span>Edit Profile</span>
          </button>
        )}
      </div>

      {/* Overview & Profile Picture */}
      <section className="study-result" aria-label="Teacher profile overview">
        <div className="flex flex-col sm:flex-row items-start sm:items-center gap-5">
          <div className="relative shrink-0">
            {activeAvatarSrc ? (
              <img
                src={activeAvatarSrc}
                alt={`${shownName} profile picture`}
                className="w-24 h-24 rounded-full object-cover border-2 border-violet-200 shadow-sm"
              />
            ) : (
              <div className="w-24 h-24 rounded-full bg-violet-600 text-white text-2xl font-bold flex items-center justify-center border-2 border-violet-200 shadow-sm">
                {getInitials(shownName)}
              </div>
            )}
          </div>

          <div className="min-w-0 flex-1 space-y-1">
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="m-0 text-xl font-bold text-slate-900">{profile.name}</h2>
              <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-semibold bg-violet-100 text-violet-800">
                Teacher
              </span>
            </div>
            {profile.display_name && (
              <p className="m-0 text-sm text-slate-600">Display name: <strong>{profile.display_name}</strong></p>
            )}
            {profile.professional_title && (
              <p className="m-0 text-sm text-violet-700 font-medium">{profile.professional_title}</p>
            )}
            <p className="m-0 text-sm text-slate-600 flex flex-wrap items-center gap-2">
              <span>{profile.email}</span>
              {profile.email_verified_at ? (
                <span className="inline-flex items-center gap-1 text-xs font-semibold text-emerald-700">
                  <CheckCircle2 className="w-3.5 h-3.5" aria-hidden="true" /> Verified
                </span>
              ) : (
                <button
                  type="button"
                  disabled={resendingVerify}
                  onClick={() => void handleResendVerification()}
                  className="text-xs font-semibold text-amber-700 underline bg-transparent border-0 p-0 cursor-pointer"
                >
                  {resendingVerify ? "Sending verification..." : "Unverified · Resend link"}
                </button>
              )}
            </p>
            <p className="m-0 text-xs text-slate-500">Member since {formatDate(profile.created_at)}</p>
          </div>
        </div>

        {/* Avatar Controls */}
        <div className="mt-5 pt-4 border-t border-violet-100 flex flex-wrap items-center gap-2">
          <input
            ref={fileInputRef}
            type="file"
            accept=".jpg,.jpeg,.png,.webp,image/jpeg,image/png,image/webp"
            className="sr-only"
            id="teacher-avatar-input"
            onChange={handleFileSelect}
          />
          <button
            type="button"
            className="secondary-button"
            disabled={avatarBusy}
            onClick={() => fileInputRef.current?.click()}
          >
            <Camera aria-hidden="true" />
            <span>{profile.avatar_url ? "Replace picture" : "Upload picture"}</span>
          </button>

          {selectedFile && (
            <>
              <button
                type="button"
                className="primary-button compact"
                disabled={avatarBusy}
                onClick={() => void handleUploadAvatar()}
              >
                {avatarBusy ? "Uploading..." : "Save picture"}
              </button>
              <button
                type="button"
                className="secondary-button"
                disabled={avatarBusy}
                onClick={cancelPreview}
              >
                <X aria-hidden="true" />
                <span>Cancel</span>
              </button>
            </>
          )}

          {profile.avatar_url && !selectedFile && (
            <button
              type="button"
              className="secondary-button danger-text"
              disabled={avatarBusy}
              onClick={() => void handleDeleteAvatar()}
            >
              <Trash2 aria-hidden="true" />
              <span>{avatarBusy ? "Removing..." : "Remove"}</span>
            </button>
          )}
        </div>
        <p className="storage-note mt-2 mb-0">JPG, JPEG, PNG, or WebP. Maximum 2 MB.</p>
        {avatarStatus && (
          <p role="status" className={`mt-2 mb-0 text-sm font-medium ${avatarStatus.type === "err" ? "text-rose-700" : "text-emerald-700"}`}>
            {avatarStatus.text}
          </p>
        )}
      </section>

      {/* Edit / View Profile Details */}
      <section className="study-result" aria-label="Profile details">
        <div className="flex items-center justify-between gap-3 mb-3">
          <h2 className="m-0">Profile Information</h2>
        </div>

        {editing ? (
          <form className="standard-form" onSubmit={(e) => void handleSaveProfile(e)} noValidate>
            <label>
              Full name *
              <input
                required
                maxLength={80}
                autoComplete="name"
                value={fullName}
                onChange={(e) => setFullName(e.target.value)}
                disabled={savingProfile}
              />
            </label>
            <label>
              Display name (optional)
              <input
                maxLength={80}
                placeholder="e.g., Prof. Alex"
                value={displayName}
                onChange={(e) => setDisplayName(e.target.value)}
                disabled={savingProfile}
              />
            </label>
            <label>
              Professional title or specialization (optional)
              <input
                maxLength={120}
                placeholder="e.g., Senior Biology Instructor"
                value={professionalTitle}
                onChange={(e) => setProfessionalTitle(e.target.value)}
                disabled={savingProfile}
              />
            </label>
            <label>
              Biography (optional)
              <textarea
                rows={4}
                maxLength={1000}
                placeholder="Share a short introduction for your students..."
                value={bio}
                onChange={(e) => setBio(e.target.value)}
                disabled={savingProfile}
              />
              <small>{bio.length}/1000 characters</small>
            </label>

            <div className="dialog-actions">
              <button type="submit" className="primary-button" disabled={savingProfile}>
                {savingProfile ? "Saving..." : "Save changes"}
              </button>
              <button type="button" className="secondary-button" disabled={savingProfile} onClick={handleCancelEdit}>
                Cancel
              </button>
            </div>
          </form>
        ) : (
          <div className="space-y-3 text-sm">
            <div>
              <span className="text-slate-500 block">Full name</span>
              <strong className="text-slate-900">{profile.name}</strong>
            </div>
            <div>
              <span className="text-slate-500 block">Display name</span>
              <span className="text-slate-800">{profile.display_name || "Not set"}</span>
            </div>
            <div>
              <span className="text-slate-500 block">Professional title / specialization</span>
              <span className="text-slate-800">{profile.professional_title || "Not set"}</span>
            </div>
            <div>
              <span className="text-slate-500 block">Biography</span>
              <p className="m-0 text-slate-800 whitespace-pre-wrap">{profile.bio || "No biography added yet."}</p>
            </div>
          </div>
        )}

        {profileStatus && (
          <p role="status" className={`mt-3 mb-0 text-sm font-medium ${profileStatus.type === "err" ? "text-rose-700" : "text-emerald-700"}`}>
            {profileStatus.text}
          </p>
        )}
      </section>

      {/* Account Security: Email Change */}
      <section className="study-result" aria-label="Change email address">
        <h2 className="flex items-center gap-2 mt-0">
          <Mail className="w-5 h-5 text-violet-700" aria-hidden="true" />
          <span>Email Address</span>
        </h2>
        <form className="standard-form" onSubmit={(e) => void handleUpdateEmail(e)} noValidate>
          <label>
            Email address
            <input
              type="email"
              required
              maxLength={255}
              autoComplete="email"
              value={newEmail}
              onChange={(e) => setNewEmail(e.target.value)}
              disabled={emailBusy}
            />
          </label>
          {profile.has_password && (
            <label>
              Current password
              <input
                type="password"
                required
                autoComplete="current-password"
                value={emailPassword}
                onChange={(e) => setEmailPassword(e.target.value)}
                disabled={emailBusy}
                placeholder="Confirm with your current password"
              />
            </label>
          )}
          <div>
            <button type="submit" className="secondary-button" disabled={emailBusy}>
              {emailBusy ? "Updating..." : "Update email"}
            </button>
          </div>
        </form>
        {emailStatus && (
          <p role="status" className={`mt-3 mb-0 text-sm font-medium ${emailStatus.type === "err" ? "text-rose-700" : "text-emerald-700"}`}>
            {emailStatus.text}
          </p>
        )}
      </section>

      {/* Account Security: Password Change */}
      <section className="study-result" aria-label="Change password">
        <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
          <h2 className="flex items-center gap-2 m-0">
            <KeyRound className="w-5 h-5 text-violet-700" aria-hidden="true" />
            <span>{profile.has_password ? "Change Password" : "Set Account Password"}</span>
          </h2>
          <Link to="/forgot-password" className="text-action">Forgot password?</Link>
        </div>
        <form className="standard-form" onSubmit={(e) => void handleUpdatePassword(e)} noValidate>
          {profile.has_password && (
            <label>
              Current password
              <input
                type="password"
                required
                autoComplete="current-password"
                value={currentPassword}
                onChange={(e) => setCurrentPassword(e.target.value)}
                disabled={passwordBusy}
              />
            </label>
          )}
          <label>
            New password
            <input
              type="password"
              required
              minLength={8}
              maxLength={72}
              autoComplete="new-password"
              value={newPassword}
              onChange={(e) => setNewPassword(e.target.value)}
              disabled={passwordBusy}
              placeholder="At least 8 chars with uppercase, lowercase, and a number"
            />
          </label>
          <label>
            Confirm new password
            <input
              type="password"
              required
              minLength={8}
              maxLength={72}
              autoComplete="new-password"
              value={confirmPassword}
              onChange={(e) => setConfirmPassword(e.target.value)}
              disabled={passwordBusy}
            />
          </label>
          <div>
            <button type="submit" className="primary-button" disabled={passwordBusy}>
              {passwordBusy ? "Updating..." : "Update password"}
            </button>
          </div>
        </form>
        {passwordStatus && (
          <p role="status" className={`mt-3 mb-0 text-sm font-medium ${passwordStatus.type === "err" ? "text-rose-700" : "text-emerald-700"}`}>
            {passwordStatus.text}
          </p>
        )}
      </section>
    </div>
  );
}
