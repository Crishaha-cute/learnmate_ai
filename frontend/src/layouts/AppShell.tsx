import { useState } from "react";
import { useAuth } from "../hooks/useAuth";
import { BarChart3, Bot, Brain, Cat, GraduationCap, House, Layers3, LogOut, Settings, Trophy, UserRound } from "lucide-react";
import { NavLink, Outlet, useNavigate } from "react-router-dom";
import { useWorkspace } from "../hooks/useWorkspace";
import { DragonChat } from "../components/DragonChat";
import { Brand } from "../components/Brand";
import { ActionIcon } from "../components/ActionIcon";

const navItems = [
  { to: "/dashboard", label: "Home", icon: House },
  { to: "/student/classrooms", label: "Classrooms", icon: GraduationCap },
  { to: "/quizzes", label: "Quizzes", icon: Brain },
  { to: "/leaderboard", label: "Leaderboard", icon: Trophy },
  { to: "/flashcards", label: "Cards", icon: Layers3, desktopOnly: true },
  { to: "/tutor", label: "Assistant", icon: Bot, desktopOnly: true },
  { to: "/pets", label: "Pet", icon: Cat },
  { to: "/progress", label: "Progress", icon: BarChart3 },
  { to: "/profile", label: "Profile", icon: UserRound },
];

const mobileNavItems = [
  { to: "/dashboard", label: "Home", icon: House },
  { to: "/student/classrooms", label: "Classes", icon: GraduationCap },
  { to: "/pets", label: "Pet", icon: Cat },
  { to: "/progress", label: "Progress", icon: BarChart3 },
  { to: "/profile", label: "Profile", icon: UserRound },
];

export function AppShell() {
  const { logout } = useAuth();
  const [signOutError, setSignOutError] = useState("");
  const [signingOut, setSigningOut] = useState(false);
  const { error } = useWorkspace();
  const navigate = useNavigate();

  const reset = async () => {
    if (signingOut) return;
    setSigningOut(true);
    try {
      await logout();
      navigate("/login");
    } catch (err) {
      setSignOutError(err instanceof Error ? err.message : "Could not sign out. Please try again.");
    } finally {
      setSigningOut(false);
    }
  };

  return (
    <div className="app-shell">
      <aside className="sidebar overflow-y-auto [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
        <Brand />
        <nav aria-label="Main navigation">
          {navItems.map(({ to, label, icon: Icon }) => (
            <NavLink key={to} to={to} end={to === "/student/classrooms"}>
              <Icon aria-hidden="true" />
              <span>{label}</span>
            </NavLink>
          ))}
        </nav>

        <div className="sidebar-footer">
          <NavLink to="/settings">
            <ActionIcon icon={Settings} label="Settings" />
          </NavLink>
          <button type="button" disabled={signingOut} onClick={reset}>
            <ActionIcon icon={LogOut} label="Sign out" />
          </button>
        </div>
      </aside>

      <main className="app-content">
        {signOutError && <p className="notice" role="alert">{signOutError}</p>}
        {error && <p className="notice" role="alert">{error}</p>}
        <Outlet />
      </main>

      <nav className="bottom-nav" aria-label="Mobile navigation">
        {mobileNavItems.map(({ to, label, icon: Icon }) => (
          <NavLink key={to} to={to}>
            <Icon aria-hidden="true" />
            <span>{label}</span>
          </NavLink>
        ))}
      </nav>
      <DragonChat />
    </div>
  );
}
