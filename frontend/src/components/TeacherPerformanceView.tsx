import { useCallback, useEffect, useState } from "react";
import {
  AlertTriangle,
  Award,
  BarChart3,
  BookOpen,
  CheckCircle2,
  ClipboardCheck,
  TrendingUp,
  UserCheck,
  Users,
} from "lucide-react";
import { Link } from "react-router-dom";
import { getClassroomPerformance, getTeacherPerformanceOverview } from "../services/teacherPerformance";
import type { PerformanceOverviewPayload } from "../types/teacherPerformance";

function formatPct(value: number | null): string {
  return value === null ? "—" : `${value}%`;
}

function formatDateTime(iso: string | null): string {
  if (!iso) return "No attempts";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "—";
  return d.toLocaleDateString(undefined, { month: "short", day: "numeric", year: "numeric" });
}

export function TeacherPerformanceView({ fixedClassroomId }: { fixedClassroomId?: number }) {
  const [classroomId, setClassroomId] = useState<number | "">(fixedClassroomId ?? "");
  const [materialId, setMaterialId] = useState<number | "">("");
  const [studentId, setStudentId] = useState<number | "">("");
  const [dateFrom, setDateFrom] = useState("");
  const [dateTo, setDateTo] = useState("");

  const [data, setData] = useState<PerformanceOverviewPayload | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const load = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const filters = {
        material_id: materialId ? Number(materialId) : undefined,
        student_id: studentId ? Number(studentId) : undefined,
        date_from: dateFrom || undefined,
        date_to: dateTo || undefined,
      };
      const payload = fixedClassroomId
        ? await getClassroomPerformance(fixedClassroomId, filters)
        : await getTeacherPerformanceOverview({
            ...filters,
            classroom_id: classroomId ? Number(classroomId) : undefined,
          });
      setData(payload);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not load performance analytics.");
    } finally {
      setLoading(false);
    }
  }, [fixedClassroomId, classroomId, materialId, studentId, dateFrom, dateTo]);

  useEffect(() => {
    void load();
  }, [load]);

  const resetFilters = () => {
    if (!fixedClassroomId) setClassroomId("");
    setMaterialId("");
    setStudentId("");
    setDateFrom("");
    setDateTo("");
  };

  const summary = data?.summary;
  const maxBucket = Math.max(1, ...(data?.score_distribution.map((b) => b.count) ?? [1]));
  const hasActiveFilters = Boolean(
    (!fixedClassroomId && classroomId) || materialId || studentId || dateFrom || dateTo
  );

  return (
    <div className="space-y-6">
      {/* Filters */}
      <section className="study-result mt-0" aria-label="Performance filters">
        <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
          <h2 className="m-0 text-sm font-bold text-slate-900">Filter Results</h2>
          {hasActiveFilters && (
            <button
              type="button"
              onClick={resetFilters}
              className="secondary-button min-h-[34px] px-3 py-1 text-xs"
            >
              Reset filters
            </button>
          )}
        </div>
        <div className="grid gap-3 grid-cols-1 sm:grid-cols-2 lg:grid-cols-3">
          {!fixedClassroomId && (
            <label className="min-w-0 text-xs font-semibold text-slate-600 grid gap-1.5">
              Classroom
              <select
                value={classroomId}
                onChange={(e) => {
                  setClassroomId(e.target.value ? Number(e.target.value) : "");
                  setMaterialId("");
                  setStudentId("");
                }}
                className="w-full min-w-0 min-h-[42px] px-3 rounded-xl border border-violet-200 bg-white text-sm text-slate-800"
              >
                <option value="">All Classrooms</option>
                {data?.filters.classrooms.map((c) => (
                  <option key={c.id} value={c.id}>{c.name}</option>
                ))}
              </select>
            </label>
          )}

          <label className="min-w-0 text-xs font-semibold text-slate-600 grid gap-1.5">
            Material
            <select
              value={materialId}
              onChange={(e) => setMaterialId(e.target.value ? Number(e.target.value) : "")}
              className="w-full min-w-0 min-h-[42px] px-3 rounded-xl border border-violet-200 bg-white text-sm text-slate-800"
            >
              <option value="">All Materials</option>
              {data?.filters.materials.map((m) => (
                <option key={m.id} value={m.id}>{m.title}</option>
              ))}
            </select>
          </label>

          <label className="min-w-0 text-xs font-semibold text-slate-600 grid gap-1.5">
            Student
            <select
              value={studentId}
              onChange={(e) => setStudentId(e.target.value ? Number(e.target.value) : "")}
              className="w-full min-w-0 min-h-[42px] px-3 rounded-xl border border-violet-200 bg-white text-sm text-slate-800"
            >
              <option value="">All Students</option>
              {data?.filters.students.map((s) => (
                <option key={s.id} value={s.id}>{s.name}</option>
              ))}
            </select>
          </label>

          <label className="min-w-0 text-xs font-semibold text-slate-600 grid gap-1.5">
            From Date
            <input
              type="date"
              value={dateFrom}
              max={dateTo || undefined}
              onChange={(e) => setDateFrom(e.target.value)}
              className="w-full min-w-0 min-h-[42px] px-3 rounded-xl border border-violet-200 bg-white text-sm text-slate-800"
            />
          </label>

          <label className="min-w-0 text-xs font-semibold text-slate-600 grid gap-1.5">
            To Date
            <input
              type="date"
              value={dateTo}
              min={dateFrom || undefined}
              onChange={(e) => setDateTo(e.target.value)}
              className="w-full min-w-0 min-h-[42px] px-3 rounded-xl border border-violet-200 bg-white text-sm text-slate-800"
            />
          </label>
        </div>
      </section>

      {error && <p className="form-error" role="alert">{error}</p>}

      {/* Summary Stat Cards */}
      <section className="stat-grid lg:grid-cols-3" aria-label="Quiz performance summary">
        <article>
          <span className="stat-icon target" aria-hidden="true"><UserCheck /></span>
          <div>
            <strong>{loading ? "…" : (summary?.students_attempted ?? 0)}</strong>
            <small>Students Attempted</small>
          </div>
        </article>
        <article>
          <span className="stat-icon target" aria-hidden="true"><ClipboardCheck /></span>
          <div>
            <strong>{loading ? "…" : (summary?.total_attempts ?? 0)}</strong>
            <small>Total Quiz Attempts</small>
          </div>
        </article>
        <article>
          <span className="stat-icon target" aria-hidden="true"><Award /></span>
          <div>
            <strong>{loading ? "…" : formatPct(summary?.average_score ?? null)}</strong>
            <small>Average Score</small>
          </div>
        </article>
        <article>
          <span className="stat-icon target" aria-hidden="true"><CheckCircle2 /></span>
          <div>
            <strong>{loading ? "…" : formatPct(summary?.completion_rate ?? null)}</strong>
            <small>Completion Rate</small>
          </div>
        </article>
        <article>
          <span className="stat-icon target" aria-hidden="true"><TrendingUp /></span>
          <div>
            <strong>
              {loading
                ? "…"
                : `${formatPct(summary?.highest_score ?? null)} / ${formatPct(summary?.lowest_score ?? null)}`}
            </strong>
            <small>Highest / Lowest Score</small>
          </div>
        </article>
        <article>
          <span className="stat-icon fire" aria-hidden="true"><Users /></span>
          <div>
            <strong>{loading ? "…" : (summary?.not_attempted_count ?? 0)}</strong>
            <small>Not Yet Attempted</small>
          </div>
        </article>
      </section>

      {/* Charts Row */}
      <div className="grid gap-4 md:grid-cols-2">
        <section className="study-result mt-0" aria-label="Score distribution">
          <div className="section-heading">
            <h2 className="flex items-center gap-2 m-0">
              <BarChart3 className="w-5 h-5 text-violet-600" aria-hidden="true" />
              <span>Score Distribution</span>
            </h2>
          </div>
          {loading ? (
            <div className="h-36 rounded-xl bg-violet-50 animate-pulse" />
          ) : (summary?.completed_attempts ?? 0) > 0 && data ? (
            <div className="space-y-3 mt-2">
              {data.score_distribution.map((bucket) => (
                <div key={bucket.label} className="space-y-1">
                  <div className="flex justify-between text-xs font-semibold text-slate-700">
                    <span>{bucket.label}</span>
                    <span>{bucket.count} {bucket.count === 1 ? "attempt" : "attempts"}</span>
                  </div>
                  <div className="progress-track">
                    <span style={{ width: `${Math.round((bucket.count / maxBucket) * 100)}%` }} />
                  </div>
                </div>
              ))}
            </div>
          ) : (
            <p className="storage-note mb-0">No completed quiz attempts yet to display score distribution.</p>
          )}
        </section>

        <section className="study-result mt-0" aria-label="Performance trend over time">
          <div className="section-heading">
            <h2 className="flex items-center gap-2 m-0">
              <TrendingUp className="w-5 h-5 text-violet-600" aria-hidden="true" />
              <span>Performance Trend</span>
            </h2>
          </div>
          {loading ? (
            <div className="h-36 rounded-xl bg-violet-50 animate-pulse" />
          ) : data && data.trend.length > 0 ? (
            <div className="space-y-2 mt-2 max-h-48 overflow-y-auto">
              {data.trend.map((pt) => (
                <div key={pt.date} className="flex items-center gap-3 text-xs">
                  <span className="w-24 text-slate-500 shrink-0">{pt.date}</span>
                  <div className="progress-track flex-1">
                    <span style={{ width: `${Math.min(100, pt.average_score)}%` }} />
                  </div>
                  <span className="w-24 text-right font-semibold text-slate-800 shrink-0">
                    {pt.average_score}% ({pt.attempts})
                  </span>
                </div>
              ))}
            </div>
          ) : (
            <p className="storage-note mb-0">Not enough completed quiz data to display trends over time.</p>
          )}
        </section>
      </div>

      {/* Performance by Material */}
      <section className="study-result mt-0" aria-label="Performance by material">
        <div className="section-heading">
          <h2 className="flex items-center gap-2 m-0">
            <BookOpen className="w-5 h-5 text-violet-600" aria-hidden="true" />
            <span>Performance by Material</span>
          </h2>
        </div>

        {loading ? (
          <div className="h-32 rounded-xl bg-violet-50 animate-pulse" />
        ) : data && data.materials.length > 0 ? (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-sm">
              <thead>
                <tr className="border-b border-violet-100 text-slate-500 text-xs uppercase">
                  <th className="py-2.5 pr-4 font-semibold">Material</th>
                  <th className="py-2.5 pr-4 font-semibold">Classroom</th>
                  <th className="py-2.5 pr-4 font-semibold">Students</th>
                  <th className="py-2.5 pr-4 font-semibold">Attempts</th>
                  <th className="py-2.5 pr-4 font-semibold">Avg Score</th>
                  <th className="py-2.5 pr-4 font-semibold">Completion</th>
                  <th className="py-2.5 text-right font-semibold">Details</th>
                </tr>
              </thead>
              <tbody>
                {data.materials.map((m) => (
                  <tr key={m.material_id} className="border-b border-slate-100 last:border-0">
                    <td className="py-3 pr-4 font-semibold text-slate-900">{m.title}</td>
                    <td className="py-3 pr-4 text-slate-600">{m.classroom_name}</td>
                    <td className="py-3 pr-4 text-slate-600">{m.students_count}</td>
                    <td className="py-3 pr-4 text-slate-600">{m.total_attempts}</td>
                    <td className="py-3 pr-4 font-semibold text-violet-700">{formatPct(m.average_score)}</td>
                    <td className="py-3 pr-4 text-slate-600">{formatPct(m.completion_rate)}</td>
                    <td className="py-3 text-right">
                      <Link to={`/teacher/performance/materials/${m.material_id}`} className="text-violet-700 font-semibold text-xs hover:underline">
                        View Details
                      </Link>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <p className="storage-note mb-0">No shared materials found for the selected filters.</p>
        )}
      </section>

      {/* Individual Student Performance */}
      <section className="study-result mt-0" aria-label="Individual student performance">
        <div className="section-heading">
          <h2 className="flex items-center gap-2 m-0">
            <Users className="w-5 h-5 text-violet-600" aria-hidden="true" />
            <span>Student Performance</span>
          </h2>
        </div>

        {loading ? (
          <div className="h-32 rounded-xl bg-violet-50 animate-pulse" />
        ) : data && data.students.length > 0 ? (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-sm">
              <thead>
                <tr className="border-b border-violet-100 text-slate-500 text-xs uppercase">
                  <th className="py-2.5 pr-4 font-semibold">Student</th>
                  <th className="py-2.5 pr-4 font-semibold">Attempts</th>
                  <th className="py-2.5 pr-4 font-semibold">Completed</th>
                  <th className="py-2.5 pr-4 font-semibold">Avg Score</th>
                  <th className="py-2.5 pr-4 font-semibold">Highest</th>
                  <th className="py-2.5 pr-4 font-semibold">Last Activity</th>
                  <th className="py-2.5 text-right font-semibold">History</th>
                </tr>
              </thead>
              <tbody>
                {data.students.map((st) => (
                  <tr key={st.id} className="border-b border-slate-100 last:border-0">
                    <td className="py-3 pr-4">
                      <strong className="text-slate-900 block">{st.name}</strong>
                      <small className="text-xs text-slate-500">{st.email}</small>
                    </td>
                    <td className="py-3 pr-4 text-slate-600">{st.attempts_count}</td>
                    <td className="py-3 pr-4 text-slate-600">{st.completed_count}</td>
                    <td className="py-3 pr-4 font-semibold text-violet-700">{formatPct(st.average_score)}</td>
                    <td className="py-3 pr-4 text-slate-700">{formatPct(st.highest_score)}</td>
                    <td className="py-3 pr-4 text-slate-500 text-xs">{formatDateTime(st.last_activity_at)}</td>
                    <td className="py-3 text-right">
                      <Link to={`/teacher/performance/students/${st.id}`} className="text-violet-700 font-semibold text-xs hover:underline">
                        View Student
                      </Link>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <p className="storage-note mb-0">No enrolled students found for the selected filters.</p>
        )}
      </section>

      {/* Frequently Missed Topics & Not Attempted Students */}
      <div className="grid gap-4 md:grid-cols-2">
        <section className="study-result mt-0" aria-label="Frequently missed questions">
          <h2 className="flex items-center gap-2 mt-0">
            <AlertTriangle className="w-5 h-5 text-amber-600" aria-hidden="true" />
            <span>Frequently Missed Questions</span>
          </h2>
          {data && data.missed_topics.length > 0 ? (
            <ul className="activity-list">
              {data.missed_topics.map((t, idx) => (
                <li key={idx}>
                  <strong className="text-sm text-slate-900">{t.prompt}</strong>
                  <time>
                    {t.material_title} · Missed {t.miss_count}/{t.attempt_count} times ({t.miss_rate}%)
                  </time>
                </li>
              ))}
            </ul>
          ) : (
            <p className="storage-note mb-0">No missed questions recorded yet.</p>
          )}
        </section>

        <section className="study-result mt-0" aria-label="Students without quiz attempts">
          <h2 className="flex items-center gap-2 mt-0">
            <Users className="w-5 h-5 text-slate-600" aria-hidden="true" />
            <span>Students Without Quiz Attempts ({data?.not_attempted_students.length ?? 0})</span>
          </h2>
          {data && data.not_attempted_students.length > 0 ? (
            <ul className="activity-list">
              {data.not_attempted_students.map((s) => (
                <li key={s.id} className="flex items-center justify-between gap-2">
                  <div>
                    <strong className="text-sm">{s.name}</strong>
                    <time>{s.email}</time>
                  </div>
                  <Link to={`/teacher/performance/students/${s.id}`} className="text-xs font-semibold text-violet-700">
                    Profile
                  </Link>
                </li>
              ))}
            </ul>
          ) : (
            <p className="storage-note mb-0">All enrolled students have attempted at least one quiz.</p>
          )}
        </section>
      </div>
    </div>
  );
}
