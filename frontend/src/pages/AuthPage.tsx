import { ArrowLeft, ArrowRight, Eye, EyeOff, Loader2, LockKeyhole, Mail, ScanFace, UserRound } from "lucide-react";
import { useRef, useState, type FormEvent } from "react";
import { Link, Navigate, useNavigate, useSearchParams } from "react-router-dom";
import { AnimatedDragon } from "../components/mascot/AnimatedDragon";
import { FaceCameraModal } from "../components/FaceCameraModal";
import { useAuth } from "../hooks/useAuth";
import { PetStatus } from "../components/PetStatus";
import { AuthStatus } from "../components/AuthStatus";
import { ApiError, apiUrl } from "../services/api";
import { getFaceLoginChallenge, isCameraSupported, verifyFaceLogin } from "../services/faceAuth";
import { useDemo } from "../hooks/useDemo";
import type { FaceLivenessProof, LivenessStep } from "../types/faceAuth";

interface AuthValues {
  fullName: string;
  email: string;
  password: string;
  confirm: string;
}

type AuthErrors = Partial<Record<keyof AuthValues, string>>;

const oauthErrorMessages: Record<string, string> = {
  cancelled: "Google sign-in was cancelled.",
  not_configured: "Google sign-in is not configured on the server.",
  missing_email: "Google did not provide an email address for your account.",
  unverified_email: "Please verify your email address with Google first.",
  wrong_role: "This Google account is registered as a student. Please use Student Sign In.",
  failed: "Could not sign in with Google. Please try again.",
};

export function AuthPage({ mode, portal = "student" }: { mode: "login" | "register"; portal?: "student" | "teacher" }) {
  const isRegister = mode === "register";
  const isTeacherPortal = portal === "teacher";
  const { user, register, login, setAuthenticatedUser, isAuthenticated, isLoading, error: authError } = useAuth();
  const { profile, isPetLoading, petLoadError } = useDemo();
  const submitting = useRef(false);
  const [requestError, setRequestError] = useState("");
  const navigate = useNavigate();
  const [params] = useSearchParams();
  const requestedReturn = params.get("return") ?? "";
  const returnTo = requestedReturn.startsWith("/verify-email?") ? requestedReturn : "/dashboard";
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [googleLoading, setGoogleLoading] = useState(false);
  const [faceLoading, setFaceLoading] = useState(false);
  const [faceChallenge, setFaceChallenge] = useState<{
    token: string;
    email: string;
    steps: LivenessStep[];
  } | null>(null);
  const [faceServerError, setFaceServerError] = useState("");
  const [rememberMe, setRememberMe] = useState(true);
  const [values, setValues] = useState<AuthValues>({ fullName: "", email: "", password: "", confirm: "" });
  const [errors, setErrors] = useState<AuthErrors>({});

  const updateValue = (field: keyof AuthValues, value: string) => {
    setValues((current) => ({ ...current, [field]: value }));
    setErrors((current) => ({ ...current, [field]: undefined }));
  };

  const validate = () => {
    const nextErrors: AuthErrors = {};
    const email = values.email.trim();
    if (isRegister && !values.fullName.trim()) nextErrors.fullName = "Enter your full name.";
    if (!email) nextErrors.email = "Enter your email address.";
    else if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) nextErrors.email = "Enter a valid email address.";
    if (!values.password) nextErrors.password = "Enter your password.";
    else if (isRegister && (values.password.length < 8 || !/[a-z]/.test(values.password) || !/[A-Z]/.test(values.password) || !/[0-9]/.test(values.password))) nextErrors.password = "Use at least 8 characters with uppercase, lowercase, and a number.";
    if (isRegister && !values.confirm) nextErrors.confirm = "Confirm your password.";
    else if (isRegister && values.password !== values.confirm) nextErrors.confirm = "Passwords do not match.";
    setErrors(nextErrors);
    return Object.keys(nextErrors).length === 0;
  };

  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (submitting.current || !validate()) return;
    submitting.current = true;
    setLoading(true);
    setRequestError("");
    try {
      if (isRegister) {
        const created = await register({
          name: values.fullName.trim(),
          email: values.email.trim(),
          password: values.password,
          password_confirmation: values.confirm,
          ...(isTeacherPortal ? { role: "teacher" as const } : {}),
        });
        navigate(created.role === "teacher" ? "/teacher/dashboard" : "/choose-pet", { replace: true });
      } else {
        const signedIn = await login({
          email: values.email.trim(),
          password: values.password,
          remember: rememberMe,
          ...(isTeacherPortal ? { role: "teacher" as const } : {}),
        });
        navigate(signedIn.role === "teacher" ? "/teacher/dashboard" : returnTo, { replace: true });
      }
    } catch (error) {
      if (error instanceof ApiError) {
        const fieldMap: Record<string, keyof AuthValues> = { name: "fullName", email: "email", password: "password", password_confirmation: "confirm" };
        const nextErrors: AuthErrors = {};
        for (const [field, messages] of Object.entries(error.errors)) {
          if (fieldMap[field]) nextErrors[fieldMap[field]] = messages[0];
        }
        setErrors(nextErrors);
        const firstFieldError = Object.values(nextErrors).find(Boolean);
        setRequestError(firstFieldError || error.message);
      } else { setRequestError("Could not complete your request. Please try again."); }
    } finally { submitting.current = false; setLoading(false); }
  };

  const oauthError = params.get("oauth_error") ?? "";
  const displayedError = requestError || authError || (oauthError ? oauthErrorMessages[oauthError] ?? oauthErrorMessages.failed : "");
  const continueWithGoogle = () => {
    if (loading || googleLoading || faceLoading) return;
    setGoogleLoading(true);
    setRequestError("");
    const query = isTeacherPortal ? "?role=teacher" : "";
    window.location.assign(`${apiUrl}/auth/google/redirect${query}`);
  };

  const startFaceLogin = async () => {
    if (loading || googleLoading || faceLoading) return;
    const email = values.email.trim();
    if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      setErrors((current) => ({ ...current, email: "Enter your registered email address first." }));
      setRequestError("Enter your registered email address before starting Face Recognition Login.");
      return;
    }
    if (!isCameraSupported()) {
      setRequestError("Camera access is unavailable in this browser or requires HTTPS.");
      return;
    }

    setFaceLoading(true);
    setRequestError("");
    setFaceServerError("");
    try {
      const res = await getFaceLoginChallenge(email, isTeacherPortal ? "teacher" : undefined);
      setFaceChallenge({
        token: res.data.challenge_token,
        email,
        steps: res.data.liveness_steps,
      });
    } catch (err) {
      if (err instanceof ApiError) {
        const firstField = Object.values(err.errors).flat()[0];
        setRequestError(firstField || err.message);
      } else {
        setRequestError(err instanceof Error ? err.message : "Could not start Face Recognition Login.");
      }
    } finally {
      setFaceLoading(false);
    }
  };

  const handleFaceLoginCaptured = async (result: {
    embedding: number[];
    liveness: FaceLivenessProof;
  }) => {
    if (!faceChallenge) return;
    setFaceLoading(true);
    setFaceServerError("");
    try {
      const res = await verifyFaceLogin({
        challenge_token: faceChallenge.token,
        email: faceChallenge.email,
        ...(isTeacherPortal ? { role: "teacher" as const } : {}),
        embedding: result.embedding,
        liveness: result.liveness,
      });
      setFaceChallenge(null);
      setAuthenticatedUser(res.user);
      navigate(res.user.role === "teacher" ? "/teacher/dashboard" : returnTo, { replace: true });
    } catch (err) {
      const msg =
        err instanceof ApiError
          ? Object.values(err.errors).flat()[0] || err.message
          : err instanceof Error
            ? err.message
            : "Face verification failed. Please try again or use your password.";
      setFaceServerError(msg);
      setRequestError(msg);
      setFaceChallenge(null);
    } finally {
      setFaceLoading(false);
    }
  };

  if (isLoading) return <AuthStatus />;
  if (isAuthenticated && user?.role === "teacher") return <Navigate to="/teacher/dashboard" replace />;
  if (isAuthenticated && (isPetLoading || petLoadError)) return <PetStatus />;
  if (isAuthenticated) return <Navigate to={profile.petSetupComplete && profile.petSpecies ? returnTo : "/choose-pet"} replace />;

  const passwordType = showPassword ? "text" : "password";
  const title = isTeacherPortal
    ? (isRegister ? "Create Teacher Account" : "Teacher Sign In")
    : (isRegister ? "Create Account" : "Welcome Back!");
  const switchTo = isTeacherPortal
    ? (isRegister ? "/teacher/login" : "/teacher/register")
    : (isRegister ? "/login" : "/register");

  return <main className="auth-page">
    <div className="auth-layout">
      <Link className="back-link" to="/welcome" aria-label="Back to welcome"><ArrowLeft /></Link>
      <div className="auth-mascot"><AnimatedDragon animation="idle" artwork="portrait" size={185} /></div>
      <section className="auth-card" aria-labelledby="auth-title">
        <h1 id="auth-title">{title}</h1>
        {isTeacherPortal && <p>Sign in to manage your classrooms, materials, and students.</p>}

        <form onSubmit={submit} noValidate aria-busy={loading}>
          {displayedError && <p className="form-error" role="alert">{displayedError}</p>}
          {isRegister && <label className="auth-field" htmlFor="full-name"><span>Full name</span><div className={`input-wrap ${errors.fullName ? "invalid" : ""}`}><UserRound aria-hidden="true" /><input id="full-name" maxLength={80} value={values.fullName} onChange={(event) => updateValue("fullName", event.target.value)} autoComplete="name" placeholder="Your full name" aria-invalid={Boolean(errors.fullName)} aria-describedby={errors.fullName ? "full-name-error" : undefined} /></div>{errors.fullName && <small id="full-name-error" className="field-error">{errors.fullName}</small>}</label>}
          <label className="auth-field" htmlFor="email"><span>Email</span><div className={`input-wrap ${errors.email ? "invalid" : ""}`}><Mail aria-hidden="true" /><input id="email" maxLength={255} value={values.email} onChange={(event) => updateValue("email", event.target.value)} type="email" inputMode="email" autoComplete="email" placeholder="you@example.com" aria-invalid={Boolean(errors.email)} aria-describedby={errors.email ? "email-error" : undefined} /></div>{errors.email && <small id="email-error" className="field-error">{errors.email}</small>}</label>
          <label className="auth-field" htmlFor="password"><span>Password</span><div className={`input-wrap ${errors.password ? "invalid" : ""}`}><LockKeyhole aria-hidden="true" /><input id="password" value={values.password} onChange={(event) => updateValue("password", event.target.value)} type={passwordType} autoComplete={isRegister ? "new-password" : "current-password"} placeholder={isRegister ? "At least 8 characters" : "Your password"} maxLength={128} aria-invalid={Boolean(errors.password)} aria-describedby={errors.password ? "password-error" : undefined} /><button type="button" aria-label={showPassword ? "Hide password" : "Show password"} onClick={() => setShowPassword((value) => !value)}>{showPassword ? <EyeOff /> : <Eye />}</button></div>{errors.password && <small id="password-error" className="field-error">{errors.password}</small>}</label>
          {isRegister && <label className="auth-field" htmlFor="confirm-password"><span>Confirm password</span><div className={`input-wrap ${errors.confirm ? "invalid" : ""}`}><LockKeyhole aria-hidden="true" /><input id="confirm-password" value={values.confirm} onChange={(event) => updateValue("confirm", event.target.value)} type={passwordType} autoComplete="new-password" placeholder="Repeat password" aria-invalid={Boolean(errors.confirm)} aria-describedby={errors.confirm ? "confirm-error" : undefined} /><button type="button" aria-label={showPassword ? "Hide passwords" : "Show passwords"} onClick={() => setShowPassword((value) => !value)}>{showPassword ? <EyeOff /> : <Eye />}</button></div>{errors.confirm && <small id="confirm-error" className="field-error">{errors.confirm}</small>}</label>}
          {!isRegister && <div className="login-options"><label className="remember-option"><input type="checkbox" checked={rememberMe} onChange={event => setRememberMe(event.target.checked)} /><span>Remember me</span></label><Link className="forgot-password-button" to="/forgot-password">Forgot password?</Link></div>}
          <button className="primary-button full-button" disabled={loading || faceLoading}>{loading ? (isRegister ? "Creating..." : "Signing in...") : isRegister ? "Create Account" : "Sign In"}{!loading && <ArrowRight aria-hidden="true" />}</button>
        </form>
        {!isRegister && (
          <>
            <div className="auth-divider"><span>OR</span></div>
            <button
              className="google-placeholder"
              type="button"
              disabled={loading || googleLoading || faceLoading}
              onClick={() => void startFaceLogin()}
              aria-label="Login with Face Recognition"
            >
              {faceLoading ? (
                <Loader2 className="w-5 h-5 animate-spin text-violet-600" aria-hidden="true" />
              ) : (
                <ScanFace className="w-5 h-5 text-violet-600" aria-hidden="true" />
              )}
              <span>{faceLoading ? "Preparing camera..." : "Login with Face Recognition"}</span>
              <span aria-hidden="true" />
            </button>
          </>
        )}
        {isRegister && <div className="auth-divider"><span>or</span></div>}
        <button className="google-placeholder mt-2.5" type="button" disabled={loading || googleLoading || faceLoading} onClick={continueWithGoogle} aria-label="Continue with Google"><img src="/google-g-logo.svg" alt="" /><span>{googleLoading ? "Connecting..." : "Continue with Google"}</span><span aria-hidden="true" /></button>
        <p className="auth-switch">{isRegister ? "Have an account?" : "New here?"} <Link to={switchTo}>{isRegister ? "Sign In" : "Create Account"}</Link></p>
        <p className="auth-switch">
          {isTeacherPortal
            ? <>Student account? <Link to="/login">Student Sign In</Link></>
            : <>Teaching a class? <Link to="/teacher/login">Teacher Sign In</Link></>}
        </p>
      </section>
    </div>
    {faceChallenge && (
      <FaceCameraModal
        title="Face Recognition Login"
        subtitle={`Verifying identity for ${faceChallenge.email}`}
        livenessSteps={faceChallenge.steps}
        submitting={faceLoading}
        serverError={faceServerError}
        onComplete={handleFaceLoginCaptured}
        onCancel={() => {
          if (!faceLoading) setFaceChallenge(null);
        }}
      />
    )}
  </main>;
}
