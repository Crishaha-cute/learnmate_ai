import { useEffect, useState } from "react";
import { AlertTriangle, ArrowLeft, Award, CheckCircle2, ChevronDown, ChevronUp, ClipboardCheck, TrendingUp, XCircle } from "lucide-react";
import { Link, useParams } from "react-router-dom";
import { DonutChart, SimpleBarChart, TrendLineChart } from "../components/AnalyticsCharts";
import { getStudentPerformance } from "../services/teacherPerformance";
import type { StudentPerformanceDetailPayload } from "../types/teacherPerformance";

function formatPct(value: number | null): string {
  return value === null ? "—" : `${value}%`;
}

function formatDate(iso: string | null): string {
  if (!iso) return "—";
  const d = new Date(iso);
  return Number.isNaN(d.getTime()) ? "—" : d.toLocaleString(undefined, { month: "short", day: "numeric", year: "numeric", hour: "numeric", minute: "2-digit" });
}

export function TeacherStudentPerformancePage() {
  const { id } = useParams();
  const studentId = Number(id);
  const [data, setData] = useState<StudentPerformanceDetailPayload | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [expandedSession, setExpandedSession] = useState<string | null>(null);

  useEffect(() => {
    if (!Number.isSafeInteger(studentId) || studentId <= 0) {
      setError("Invalid student ID.");
      setLoading(false);
      return;
    }
    let active = true;
    void getStudentPerformance(studentId)
      .then((res) => {
        if (!active) return;
        setData(res);
        setError("");
      })
      .catch((err: unknown) => {
        if (!active) return;
        setError(err instanceof Error ? err.message : "Could not load student performance.");
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => { active = false; };
  }, [studentId]);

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
          <p className="form-error" role="alert">{error || "Student performance unavailable."}</p>
        </section>
      </div>
    );
  }

  const { student, summary, score_progression, score_distribution, answer_breakdown, activity_over_time, topics_to_improve, history } = data;

  return (
    <div className="page">
      <Link to="/teacher/performance" className="text-action mb-2">
        <ArrowLeft className="w-4 h-4 mr-1" aria-hidden="true" /> Back to Performance
      </Link>

      <div className="page-heading">
        <div>
          <p>{student.email} · {student.classrooms.map((c) => c.name).join(", ")}</p>
          <h1>{student.name}</h1>
        </div>
      </div>

      <section className="stat-grid lg:grid-cols-4 mb-6" aria-label="Student quiz summary">
        <article>
          <span className="stat-icon target" aria-hidden="true"><ClipboardCheck /></span>
          <div><strong>{summary.total_attempts}</strong><small>Quiz Attempts</small></div>
        </article>
        <article>
          <span className="stat-icon target" aria-hidden="true"><CheckCircle2 /></span>
          <div><strong>{summary.completed_attempts}</strong><small>Completed Quizzes</small></div>
        </article>
        <article>
          <span className="stat-icon target" aria-hidden="true"><Award /></span>
          <div><strong>{formatPct(summary.average_score)}</strong><small>Average Score</small></div>
        </article>
        <article>
          <span className="stat-icon target" aria-hidden="true"><TrendingUp /></span>
          <div><strong>{formatPct(summary.highest_score)}</strong><small>Highest Score</small></div>
        </article>
      </section>

      {/* Student Analytics Charts */}
      <div className="grid gap-4 md:grid-cols-2 mb-6">
        <section className="study-result mt-0" aria-label="Student score progression">
          <h2 className="mt-0">Score Progression</h2>
          <TrendLineChart
            data={score_progression ?? []}
            dataKey="percentage"
            name="Score (%)"
            emptyText="No completed quizzes yet to plot score progression."
          />
        </section>

        <section className="study-result mt-0" aria-label="Quiz score distribution">
          <h2 className="mt-0">Score Distribution</h2>
          <SimpleBarChart
            data={score_distribution ?? []}
            xKey="label"
            bars={[{ key: "count", name: "Quizzes", color: "#6d3ceb" }]}
            emptyText="No completed quizzes yet."
          />
        </section>

        <section className="study-result mt-0" aria-label="Correct vs incorrect answers">
          <h2 className="mt-0">Correct vs. Incorrect Answers</h2>
          <DonutChart
            data={
              answer_breakdown
                ? [
                    { name: "Correct", value: answer_breakdown.correct },
                    { name: "Incorrect", value: answer_breakdown.incorrect },
                  ]
                : []
            }
            colors={["#10b981", "#ef4444"]}
            emptyText="No graded answers yet."
          />
        </section>

        <section className="study-result mt-0" aria-label="Student activity over time">
          <h2 className="mt-0">Activity Over Time</h2>
          <SimpleBarChart
            data={activity_over_time ?? []}
            xKey="date"
            bars={[{ key: "attempts", name: "Attempts", color: "#3b82f6" }]}
            emptyText="No quiz activity recorded yet."
          />
        </section>
      </div>

      <div className="grid gap-4 lg:grid-cols-3">
        <section className="study-result mt-0 lg:col-span-2" aria-label="Quiz history">
          <h2 className="mt-0">Quiz History ({history.length})</h2>
          {history.length > 0 ? (
            <div className="space-y-3">
              {history.map((item) => {
                const isOpen = expandedSession === item.session_id;
                return (
                  <article key={item.session_id} className="p-4 rounded-xl border border-violet-100 bg-white">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div>
                        <strong className="text-sm text-slate-900 block">{item.quiz_title}</strong>
                        <small className="text-xs text-slate-500">
                          {item.material_title ? `Source: ${item.material_title}` : "Classroom quiz"}
                          {item.classroom_name ? ` · ${item.classroom_name}` : ""}
                          {` · ${formatDate(item.attempted_at)}`}
                        </small>
                      </div>
                      <div className="flex items-center gap-2">
                        <span className={`px-2.5 py-0.5 rounded-full text-xs font-semibold ${item.completed ? "bg-emerald-100 text-emerald-700" : "bg-amber-100 text-amber-800"}`}>
                          {item.completed && item.total ? `${item.score}/${item.total} (${item.percentage}%)` : "In Progress"}
                        </span>
                        {item.questions.length > 0 && (
                          <button
                            type="button"
                            onClick={() => setExpandedSession(isOpen ? null : item.session_id)}
                            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-violet-200 bg-white text-xs font-semibold text-violet-700 cursor-pointer"
                          >
                            <span>{isOpen ? "Hide" : "Review"}</span>
                            {isOpen ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
                          </button>
                        )}
                      </div>
                    </div>

                    {isOpen && item.questions.length > 0 && (
                      <div className="mt-3 pt-3 border-t border-slate-100 space-y-2">
                        {item.questions.map((q, idx) => (
                          <div key={idx} className="p-3 rounded-lg bg-slate-50 text-xs">
                            <div className="flex items-start gap-2">
                              {q.correct ? (
                                <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" aria-hidden="true" />
                              ) : (
                                <XCircle className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" aria-hidden="true" />
                              )}
                              <div className="space-y-1">
                                <strong className="text-slate-900 block">{q.prompt}</strong>
                                <p className="m-0 text-slate-600">
                                  Student answer: <strong>{q.student_answer || "(blank)"}</strong>
                                </p>
                                {!q.correct && q.expected.length > 0 && (
                                  <p className="m-0 text-emerald-700">
                                    Expected: <strong>{q.expected.join(", ")}</strong>
                                  </p>
                                )}
                              </div>
                            </div>
                          </div>
                        ))}
                      </div>
                    )}
                  </article>
                );
              })}
            </div>
          ) : (
            <p className="storage-note mb-0">This student has not attempted any quizzes from your shared materials yet.</p>
          )}
        </section>

        <section className="study-result mt-0" aria-label="Topics requiring improvement">
          <h2 className="flex items-center gap-2 mt-0">
            <AlertTriangle className="w-5 h-5 text-amber-600" aria-hidden="true" />
            <span>Topics Requiring Improvement</span>
          </h2>
          {topics_to_improve.length > 0 ? (
            <ul className="activity-list">
              {topics_to_improve.map((t, idx) => (
                <li key={idx}>
                  <strong className="text-sm text-slate-900">{t.prompt}</strong>
                  <time>{t.material_title} · Missed {t.miss_count} time{t.miss_count === 1 ? "" : "s"}</time>
                </li>
              ))}
            </ul>
          ) : (
            <p className="storage-note mb-0">No missed questions recorded yet.</p>
          )}
        </section>
      </div>
    </div>
  );
}
