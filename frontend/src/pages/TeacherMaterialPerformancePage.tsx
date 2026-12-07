import { useEffect, useState } from "react";
import { AlertTriangle, ArrowLeft, Award, CheckCircle2, ClipboardCheck, UserCheck } from "lucide-react";
import { Link, useParams } from "react-router-dom";
import { getMaterialPerformance } from "../services/teacherPerformance";
import type { MaterialPerformanceDetailPayload } from "../types/teacherPerformance";

function formatPct(value: number | null): string {
  return value === null ? "—" : `${value}%`;
}

function formatDate(iso: string | null): string {
  if (!iso) return "—";
  const d = new Date(iso);
  return Number.isNaN(d.getTime()) ? "—" : d.toLocaleString(undefined, { month: "short", day: "numeric", year: "numeric", hour: "numeric", minute: "2-digit" });
}

export function TeacherMaterialPerformancePage() {
  const { id } = useParams();
  const materialId = Number(id);
  const [data, setData] = useState<MaterialPerformanceDetailPayload | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    if (!Number.isSafeInteger(materialId) || materialId <= 0) {
      setError("Invalid material ID.");
      setLoading(false);
      return;
    }
    let active = true;
    void getMaterialPerformance(materialId)
      .then((res) => {
        if (!active) return;
        setData(res);
        setError("");
      })
      .catch((err: unknown) => {
        if (!active) return;
        setError(err instanceof Error ? err.message : "Could not load material performance.");
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => { active = false; };
  }, [materialId]);

  if (loading) {
    return (
      <div className="page">
        <div className="h-8 w-44 rounded-lg bg-violet-50 animate-pulse mb-4" />
        <div className="h-44 rounded-2xl bg-violet-50 animate-pulse" />
      </div>
    );
  }

  if (error || !data) {
    return (
      <div className="page feature-page">
        <Link to="/teacher/performance" className="text-action mb-4">
          <ArrowLeft className="w-4 h-4 mr-1" aria-hidden="true" /> Back to Performance
        </Link>
        <section className="study-result">
          <p className="form-error" role="alert">{error || "Material performance unavailable."}</p>
        </section>
      </div>
    );
  }

  const { material, summary, missed_topics, attempts } = data;

  return (
    <div className="page">
      <Link to="/teacher/performance" className="text-action mb-2">
        <ArrowLeft className="w-4 h-4 mr-1" aria-hidden="true" /> Back to Performance
      </Link>

      <div className="page-heading">
        <div>
          <p>{material.classroom_name} · {material.file_type.toUpperCase()}</p>
          <h1>{material.title}</h1>
        </div>
      </div>

      <section className="stat-grid lg:grid-cols-4 mb-6" aria-label="Material quiz metrics">
        <article>
          <span className="stat-icon target" aria-hidden="true"><UserCheck /></span>
          <div><strong>{summary.students_attempted}</strong><small>Students Attempted</small></div>
        </article>
        <article>
          <span className="stat-icon target" aria-hidden="true"><ClipboardCheck /></span>
          <div><strong>{summary.total_attempts}</strong><small>Total Attempts</small></div>
        </article>
        <article>
          <span className="stat-icon target" aria-hidden="true"><Award /></span>
          <div><strong>{formatPct(summary.average_score)}</strong><small>Average Score</small></div>
        </article>
        <article>
          <span className="stat-icon target" aria-hidden="true"><CheckCircle2 /></span>
          <div><strong>{formatPct(summary.completion_rate)}</strong><small>Completion Rate</small></div>
        </article>
      </section>

      <div className="grid gap-4 lg:grid-cols-3">
        <section className="study-result mt-0 lg:col-span-2" aria-label="Student attempts">
          <h2 className="mt-0">Student Quiz Attempts ({attempts.length})</h2>
          {attempts.length > 0 ? (
            <>
              <div className="md:hidden space-y-2.5">
                {attempts.map((a) => (
                  <div key={a.session_id} className="p-3 rounded-xl border border-violet-100 bg-violet-50/30 space-y-1.5">
                    <div className="flex items-start justify-between gap-2 min-w-0">
                      <Link
                        to={`/teacher/performance/students/${a.student_id}`}
                        className="font-semibold text-sm text-violet-700 hover:underline break-words min-w-0"
                      >
                        {a.student_name}
                      </Link>
                      <span
                        className={`px-2 py-0.5 rounded-full text-xs font-semibold shrink-0 ${
                          a.completed ? "bg-emerald-100 text-emerald-700" : "bg-amber-100 text-amber-800"
                        }`}
                      >
                        {a.completed ? "Completed" : "In Progress"}
                      </span>
                    </div>
                    <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-600">
                      <span className="capitalize">{a.difficulty}</span>
                      <span className="font-semibold text-slate-900">
                        {a.completed && a.total ? `${a.score}/${a.total} (${a.percentage}%)` : "—"}
                      </span>
                    </div>
                    <div className="text-[11px] text-slate-500">{formatDate(a.attempted_at)}</div>
                  </div>
                ))}
              </div>

              <div className="hidden md:block overflow-x-auto">
                <table className="w-full text-left border-collapse text-sm">
                  <thead>
                    <tr className="border-b border-violet-100 text-slate-500 text-xs uppercase">
                      <th className="py-2 pr-4 font-semibold">Student</th>
                      <th className="py-2 pr-4 font-semibold">Difficulty</th>
                      <th className="py-2 pr-4 font-semibold">Score</th>
                      <th className="py-2 pr-4 font-semibold">Status</th>
                      <th className="py-2 font-semibold">Date</th>
                    </tr>
                  </thead>
                  <tbody>
                    {attempts.map((a) => (
                      <tr key={a.session_id} className="border-b border-slate-100 last:border-0">
                        <td className="py-3 pr-4">
                          <Link to={`/teacher/performance/students/${a.student_id}`} className="font-semibold text-violet-700 hover:underline">
                            {a.student_name}
                          </Link>
                        </td>
                        <td className="py-3 pr-4 capitalize text-slate-600">{a.difficulty}</td>
                        <td className="py-3 pr-4 font-semibold text-slate-900">
                          {a.completed && a.total ? `${a.score}/${a.total} (${a.percentage}%)` : "—"}
                        </td>
                        <td className="py-3 pr-4">
                          <span className={`px-2 py-0.5 rounded-full text-xs font-semibold ${a.completed ? "bg-emerald-100 text-emerald-700" : "bg-amber-100 text-amber-800"}`}>
                            {a.completed ? "Completed" : "In Progress"}
                          </span>
                        </td>
                        <td className="py-3 text-xs text-slate-500">{formatDate(a.attempted_at)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </>
          ) : (
            <p className="storage-note mb-0">No students have generated quizzes from this material yet.</p>
          )}
        </section>

        <section className="study-result mt-0" aria-label="Frequently missed questions">
          <h2 className="flex items-center gap-2 mt-0">
            <AlertTriangle className="w-5 h-5 text-amber-600" aria-hidden="true" />
            <span>Missed Questions</span>
          </h2>
          {missed_topics.length > 0 ? (
            <ul className="activity-list">
              {missed_topics.map((t, idx) => (
                <li key={idx}>
                  <strong className="text-sm text-slate-900">{t.prompt}</strong>
                  <time>Missed {t.miss_count}/{t.attempt_count} times ({t.miss_rate}%)</time>
                </li>
              ))}
            </ul>
          ) : (
            <p className="storage-note mb-0">No missed questions recorded for this material yet.</p>
          )}
        </section>
      </div>
    </div>
  );
}
