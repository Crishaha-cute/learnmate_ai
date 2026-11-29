import { useEffect, useState } from "react";
import { BookOpen, ClipboardCheck, GraduationCap, LayoutDashboard, LogOut, Users } from "lucide-react";
import { NavLink, useNavigate } from "react-router-dom";
import { ActionIcon } from "../components/ActionIcon";
import { Brand } from "../components/Brand";
import { useAuth } from "../hooks/useAuth";
import { request } from "../services/api";

interface TeacherDashboardPayload {
  teacher: {
    id: number;
    name: string;
    email: string;
    role: string;
    email_verified_at: string | null;
  };
  stats: {
    classrooms_count: number;
    students_count: number;
    materials_count: number;
    assessments_count: number;
  };
}

export function TeacherDashboardPage() {
  const { user, logout } = useAuth();
  const navigate = useNavigate();
  const [data, setData] = useState<TeacherDashboardPayload | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [signingOut, setSigningOut] = useState(false);

  useEffect(() => {
    let active = true;
    void request<TeacherDashboardPayload>("/api/teacher/dashboard")
      .then((payload) => {
        if (!active) return;
        setData(payload);
        setError("");
      })
      .catch((err: unknown) => {
        if (!active) return;
        setError(err instanceof Error ? err.message : "Could not load teacher dashboard.");
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => { active = false; };
  }, []);

  const handleLogout = async () => {
    if (signingOut) return;
    setSigningOut(true);
    try {
      await logout();
      navigate("/teacher/login", { replace: true });
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not sign out. Please try again.");
    } finally {
      setSigningOut(false);
    }
  };

  const teacherName = data?.teacher.name ?? user?.name ?? "Teacher";
  const teacherEmail = data?.teacher.email ?? user?.email ?? "";
  const stats = data?.stats;

  return (
    <div className="app-shell">
      <aside className="sidebar">
        <Brand />
        <nav aria-label="Teacher navigation">
          <NavLink to="/teacher/dashboard">
            <LayoutDashboard aria-hidden="true" />
            <span>Dashboard</span>
          </NavLink>
        </nav>
        <div className="sidebar-footer">
          <button type="button" disabled={signingOut} onClick={() => void handleLogout()}>
            <ActionIcon icon={LogOut} label={signingOut ? "Signing out..." : "Sign out"} />
          </button>
        </div>
      </aside>

      <main className="app-content">
        <div className="page">
          <div className="page-heading">
            <div>
              <p>Teacher Portal</p>
              <h1>Welcome, {teacherName}</h1>
            </div>
            <button
              type="button"
              className="secondary-button"
              disabled={signingOut}
              onClick={() => void handleLogout()}
            >
              <LogOut aria-hidden="true" />
              <span>{signingOut ? "Signing out..." : "Sign Out"}</span>
            </button>
          </div>

          {error && <p className="form-error" role="alert">{error}</p>}

          <section className="stat-grid" aria-label="Teacher overview">
            <article>
              <span className="stat-icon target" aria-hidden="true"><GraduationCap /></span>
              <div>
                <strong>{loading ? "…" : (stats?.classrooms_count ?? 0)}</strong>
                <small>Classrooms</small>
              </div>
            </article>
            <article>
              <span className="stat-icon target" aria-hidden="true"><Users /></span>
              <div>
                <strong>{loading ? "…" : (stats?.students_count ?? 0)}</strong>
                <small>Students</small>
              </div>
            </article>
            <article>
              <span className="stat-icon target" aria-hidden="true"><BookOpen /></span>
              <div>
                <strong>{loading ? "…" : (stats?.materials_count ?? 0)}</strong>
                <small>Materials</small>
              </div>
            </article>
            <article>
              <span className="stat-icon fire" aria-hidden="true"><ClipboardCheck /></span>
              <div>
                <strong>{loading ? "…" : (stats?.assessments_count ?? 0)}</strong>
                <small>Assessments</small>
              </div>
            </article>
          </section>

          <section className="study-result" aria-label="Teacher account details">
            <h2>Signed-in Teacher Account</h2>
            <p className="storage-note">
              Authenticated as <strong>{teacherName}</strong> ({teacherEmail}) · Role: <strong>teacher</strong>
            </p>
            <p className="storage-note">
              Classroom management, student rosters, learning material uploads, and assessment tools will appear here as they are enabled.
            </p>
          </section>
        </div>
      </main>
    </div>
  );
}
