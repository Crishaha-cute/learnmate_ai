import { useState } from "react";
import { BarChart3, GraduationCap, LayoutDashboard, LogOut, UserRound } from "lucide-react";
import { NavLink, Outlet, useNavigate } from "react-router-dom";
import { ActionIcon } from "../components/ActionIcon";
import { Brand } from "../components/Brand";
import { useAuth } from "../hooks/useAuth";
import { apiUrl } from "../services/api";

function getInitials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return "T";
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
}

export function TeacherShell() {
  const { user, logout } = useAuth();
  const navigate = useNavigate();
  const [signingOut, setSigningOut] = useState(false);
  const [signOutError, setSignOutError] = useState("");

  const displayName = user?.display_name?.trim() || user?.name || "Teacher";
  const avatarSrc = user?.avatar_url ? `${apiUrl}${user.avatar_url}` : null;

  const handleSignOut = async () => {
    if (signingOut) return;
    setSigningOut(true);
    setSignOutError("");
    try {
      await logout();
      navigate("/teacher/login", { replace: true });
    } catch (err) {
      setSignOutError(err instanceof Error ? err.message : "Could not sign out. Please try again.");
    } finally {
      setSigningOut(false);
    }
  };

  return (
    <div className="app-shell">
      <aside className="sidebar">
        <Brand />
        <div className="flex items-center gap-3 px-2 py-3 mb-3 rounded-xl bg-violet-50/70 border border-violet-100">
          {avatarSrc ? (
            <img
              src={avatarSrc}
              alt={`${displayName} profile`}
              className="w-10 h-10 rounded-full object-cover border border-violet-200 shrink-0"
            />
          ) : (
            <div className="w-10 h-10 rounded-full bg-violet-600 text-white font-semibold text-sm flex items-center justify-center shrink-0">
              {getInitials(displayName)}
            </div>
          )}
          <div className="min-w-0">
            <div className="text-sm font-semibold text-slate-900 truncate">{displayName}</div>
            <div className="text-xs text-violet-700 font-medium">Teacher</div>
          </div>
        </div>

        <nav aria-label="Teacher navigation">
          <NavLink to="/teacher/dashboard">
            <LayoutDashboard aria-hidden="true" />
            <span>Dashboard</span>
          </NavLink>
          <NavLink to="/teacher/classrooms">
            <GraduationCap aria-hidden="true" />
            <span>Classrooms</span>
          </NavLink>
          <NavLink to="/teacher/performance">
            <BarChart3 aria-hidden="true" />
            <span>Performance</span>
          </NavLink>
          <NavLink to="/teacher/profile">
            <UserRound aria-hidden="true" />
            <span>Profile</span>
          </NavLink>
        </nav>

        <div className="sidebar-footer">
          <button type="button" disabled={signingOut} onClick={() => void handleSignOut()}>
            <ActionIcon icon={LogOut} label={signingOut ? "Signing out..." : "Sign out"} />
          </button>
        </div>
      </aside>

      <main className="app-content">
        {signOutError && <p className="notice" role="alert">{signOutError}</p>}
        <Outlet />
      </main>

      <nav className="bottom-nav" style={{ gridTemplateColumns: "repeat(5, 1fr)" }} aria-label="Teacher mobile navigation">
        <NavLink to="/teacher/dashboard">
          <LayoutDashboard aria-hidden="true" />
          <span>Dashboard</span>
        </NavLink>
        <NavLink to="/teacher/classrooms">
          <GraduationCap aria-hidden="true" />
          <span>Classrooms</span>
        </NavLink>
        <NavLink to="/teacher/performance">
          <BarChart3 aria-hidden="true" />
          <span>Stats</span>
        </NavLink>
        <NavLink to="/teacher/profile">
          <UserRound aria-hidden="true" />
          <span>Profile</span>
        </NavLink>
        <button
          type="button"
          disabled={signingOut}
          onClick={() => void handleSignOut()}
          className="flex flex-col items-center justify-center gap-1 h-full text-xs text-slate-500 bg-transparent border-0 cursor-pointer"
        >
          <LogOut aria-hidden="true" />
          <span>{signingOut ? "..." : "Sign out"}</span>
        </button>
      </nav>
    </div>
  );
}
