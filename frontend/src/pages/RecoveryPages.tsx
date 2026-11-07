import { useEffect, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { initializeCsrf, request } from "../services/api";
import { aiError } from "../services/ai";
import { useAuth } from "../hooks/useAuth";
import { AuthStatus } from "../components/AuthStatus";

export function PasswordRecoveryPage({ reset = false }: { reset?: boolean }) {
  const { isLoading } = useAuth();
  const [params] = useSearchParams();
  const [email, setEmail] = useState(params.get("email") ?? "");
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");
  if (isLoading) return <AuthStatus />;
  return <main className="auth-page"><div className="auth-layout"><section className="auth-card"><h1>{reset ? "Reset password" : "Forgot password"}</h1><form className="standard-form" onSubmit={async event => {
    event.preventDefault(); if (busy) return; setBusy(true); setError(""); setMessage("");
    try {
      await initializeCsrf(); const result = await request<{ message: string }>(reset ? "/reset-password" : "/forgot-password", { method: "POST", body: JSON.stringify({ email, ...(reset ? { token: params.get("token"), password, password_confirmation: confirm } : {}) }) });
      setMessage(result.message); setPassword(""); setConfirm(""); if (reset) window.history.replaceState(null, "", "/reset-password");
    } catch (err) { setError(aiError(err)); } finally { setBusy(false); }
  }}><label>Email<input type="email" autoComplete="email" required maxLength={255} value={email} onChange={event => setEmail(event.target.value)} /></label>{reset && <><label>New password<input type="password" autoComplete="new-password" required minLength={8} maxLength={72} value={password} onChange={event => setPassword(event.target.value)} /><small>Use uppercase, lowercase, and a number.</small></label><label>Confirm password<input type="password" autoComplete="new-password" required value={confirm} onChange={event => setConfirm(event.target.value)} /></label></>}{error && <p className="form-error" role="alert">{error}</p>}{message && <p className="notice" role="status">{message}</p>}<button className="primary-button" disabled={busy || (reset && Boolean(message))}>{busy ? "Please wait…" : reset ? "Reset password" : "Send reset link"}</button><Link className="text-action" to="/login">Back to sign in</Link></form></section></div></main>;
}

export function EmailVerificationNotice() {
  const { user } = useAuth(); const [message, setMessage] = useState(""); const [error, setError] = useState(""); const [busy, setBusy] = useState(false);
  if (user?.email_verified_at) return <p className="storage-note">Email verified</p>;
  return <section className="study-result"><h2>Verify your email</h2><button className="secondary-button" disabled={busy} onClick={async () => { setBusy(true); setError(""); try { const response = await request<{ message: string }>("/api/email/verification-notification", { method: "POST" }); setMessage(response.message); } catch (err) { setError(aiError(err)); } finally { setBusy(false); } }}>{busy ? "Sending…" : "Send verification email"}</button>{message && <p role="status">{message}</p>}{error && <p className="form-error" role="alert">{error}</p>}</section>;
}

export function VerifyEmailPage() {
  const [params] = useSearchParams(); const { isAuthenticated, isLoading, refreshUser } = useAuth();
  const link = params.get("link") ?? ""; const [message, setMessage] = useState(""); const [error, setError] = useState("");
  useEffect(() => {
    if (!isAuthenticated || !link.startsWith("/api/email/verify/") || link.includes("#")) return;
    let active = true;
    request<{ message: string }>(link).then(result => { if (active) { setMessage(result.message); void refreshUser(); } }).catch(err => { if (active) setError(aiError(err)); });
    return () => { active = false; };
  }, [isAuthenticated, link, refreshUser]);
  return <main className="auth-page"><section className="auth-card"><h1>Verify email</h1>{isLoading ? <p role="status">Checking session…</p> : !isAuthenticated ? <Link to={`/login?return=${encodeURIComponent(`/verify-email?link=${encodeURIComponent(link)}`)}`}>Sign in to verify your email</Link> : <><p role="status">{message || (error ? "" : "Verifying…")}</p>{(!link.startsWith("/api/email/verify/") || error) && <p className="form-error" role="alert">{error || "Invalid verification link."}</p>}<Link to="/profile">Open profile</Link></>}</section></main>;
}
