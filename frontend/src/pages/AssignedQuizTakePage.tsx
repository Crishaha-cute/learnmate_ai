import { useCallback, useEffect, useRef, useState } from "react";
import { ArrowLeft, CheckCircle2, Clock, XCircle } from "lucide-react";
import { Link, useParams } from "react-router-dom";
import { ProgressBar } from "../components/ProgressBar";
import { ApiError } from "../services/api";
import {
  getStudentAssignedQuizSession,
  submitStudentAssignedQuiz,
} from "../services/studentAssignedQuizzes";
import type { StudentQuizSession } from "../types/teacherQuiz";

function formatTimer(seconds: number): string {
  const m = Math.floor(seconds / 60);
  const s = seconds % 60;
  return `${m}:${String(s).padStart(2, "0")}`;
}

export function AssignedQuizTakePage() {
  const { sessionId = "" } = useParams();
  const [session, setSession] = useState<StudentQuizSession | null>(null);
  const [answers, setAnswers] = useState<Record<string, string | string[]>>({});
  const [position, setPosition] = useState(0);
  const [remainingSeconds, setRemainingSeconds] = useState<number | null>(null);
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState("");
  const submitLock = useRef(false);

  useEffect(() => {
    let active = true;
    setLoading(true);
    void getStudentAssignedQuizSession(sessionId)
      .then((res) => {
        if (!active) return;
        setSession(res.session);
        setAnswers(res.session.answers ?? {});
        setRemainingSeconds(res.session.remaining_seconds);
        setError("");
      })
      .catch((err: unknown) => {
        if (!active) return;
        setError(err instanceof Error ? err.message : "Could not load quiz session.");
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => { active = false; };
  }, [sessionId]);

  const handleSubmit = useCallback(async () => {
    if (!session || submitLock.current || session.result) return;
    submitLock.current = true;
    setSubmitting(true);
    setError("");
    try {
      const res = await submitStudentAssignedQuiz(session.assignment_id, session.id, answers);
      setSession(res.session);
    } catch (err) {
      const msg =
        err instanceof ApiError
          ? Object.values(err.errors).flat()[0] || err.message
          : "Could not submit quiz.";
      setError(msg);
    } finally {
      submitLock.current = false;
      setSubmitting(false);
    }
  }, [session, answers]);

  useEffect(() => {
    if (remainingSeconds === null || session?.result) return;
    if (remainingSeconds <= 0) {
      void handleSubmit();
      return;
    }
    const timer = window.setInterval(() => {
      setRemainingSeconds((prev) => (prev === null ? null : Math.max(0, prev - 1)));
    }, 1000);
    return () => window.clearInterval(timer);
  }, [remainingSeconds, session?.result, handleSubmit]);

  const selectSingle = (origIndex: number, option: string) => {
    setAnswers((prev) => ({ ...prev, [String(origIndex)]: option }));
  };

  const toggleMulti = (origIndex: number, option: string) => {
    setAnswers((prev) => {
      const key = String(origIndex);
      const current = Array.isArray(prev[key]) ? (prev[key] as string[]) : [];
      const next = current.includes(option)
        ? current.filter((o) => o !== option)
        : [...current, option];
      return { ...prev, [key]: next };
    });
  };

  if (loading) {
    return (
      <div className="page feature-page">
        <div className="h-8 w-44 rounded-lg bg-violet-50 animate-pulse mb-4" />
        <div className="h-56 rounded-2xl bg-violet-50 animate-pulse" />
      </div>
    );
  }

  if (error && !session) {
    return (
      <div className="page feature-page">
        <Link to="/quizzes" className="text-action mb-4">
          <ArrowLeft className="w-4 h-4 mr-1" aria-hidden="true" /> Back to Quizzes
        </Link>
        <section className="study-result"><p className="form-error" role="alert">{error}</p></section>
      </div>
    );
  }

  if (!session) return null;

  if (session.result) {
    const pct = session.result.total > 0 ? Math.round((session.result.score / session.result.total) * 100) : 0;
    return (
      <div className="page feature-page">
        <Link to="/quizzes" className="text-action mb-2">
          <ArrowLeft className="w-4 h-4 mr-1" aria-hidden="true" /> Back to Quizzes
        </Link>
        <div className="page-heading">
          <div>
            <p>{session.classroom_name} · {session.material_title}</p>
            <h1>{session.title} — Results</h1>
          </div>
          <div className="px-4 py-2 rounded-2xl bg-violet-100 text-violet-900 font-bold text-lg">
            {session.result.score} / {session.result.total} ({pct}%)
          </div>
        </div>

        <div className="space-y-3">
          {session.result.questions.map((res, idx) => (
            <article key={idx} className="study-result mt-0">
              <div className="flex items-start gap-2">
                {res.correct ? (
                  <CheckCircle2 className="w-5 h-5 text-emerald-600 shrink-0 mt-0.5" aria-hidden="true" />
                ) : (
                  <XCircle className="w-5 h-5 text-rose-600 shrink-0 mt-0.5" aria-hidden="true" />
                )}
                <div className="space-y-1 text-sm">
                  <strong className="text-slate-900 block">
                    {idx + 1}. {session.questions.find((q) => q.index === idx)?.prompt ?? `Question ${idx + 1}`}
                  </strong>
                  <p className="m-0 text-slate-600">Your answer: <strong>{res.answer || "(blank)"}</strong></p>
                  {!res.correct && (
                    <p className="m-0 text-emerald-700">Expected: <strong>{res.expected.join(", ")}</strong></p>
                  )}
                  <p className="m-0 text-xs text-slate-500">{res.explanation}</p>
                </div>
              </div>
            </article>
          ))}
        </div>
      </div>
    );
  }

  const currentQuestion = session.questions[position];
  const answeredCount = session.questions.filter((q) => {
    const val = answers[String(q.index)];
    return Array.isArray(val) ? val.length > 0 : Boolean(val && String(val).trim());
  }).length;

  return (
    <div className="page feature-page">
      <div className="page-heading flex-wrap">
        <div>
          <p>{session.classroom_name} · {session.material_title}</p>
          <h1>{session.title}</h1>
        </div>
        {remainingSeconds !== null && (
          <div
            role="timer"
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl font-mono font-bold text-sm ${
              remainingSeconds <= 60 ? "bg-rose-100 text-rose-700" : "bg-violet-100 text-violet-800"
            }`}
          >
            <Clock className="w-4 h-4" aria-hidden="true" />
            <span>{formatTimer(remainingSeconds)}</span>
          </div>
        )}
      </div>

      {session.instructions && <p className="notice">{session.instructions}</p>}
      {error && <p className="form-error mb-3" role="alert">{error}</p>}

      {currentQuestion && (
        <section className="study-result mt-0 space-y-4">
          <div className="flex items-center justify-between text-xs text-slate-500">
            <span>Question {position + 1} of {session.questions.length}</span>
            <span>{answeredCount} of {session.questions.length} answered</span>
          </div>
          <ProgressBar value={(answeredCount / Math.max(1, session.questions.length)) * 100} label="Quiz progress" />

          <h2 className="text-lg font-bold text-slate-900 m-0">{currentQuestion.prompt}</h2>
          {currentQuestion.type === "multiple_answer" && (
            <p className="text-xs text-violet-700 font-medium m-0">Select all answers that apply.</p>
          )}

          <div className="grid gap-2">
            {currentQuestion.options.map((option) => {
              const key = String(currentQuestion.index);
              const val = answers[key];
              const isMulti = currentQuestion.type === "multiple_answer";
              const checked = isMulti ? Array.isArray(val) && val.includes(option) : val === option;

              return (
                <label
                  key={option}
                  className={`flex items-center gap-3 p-3.5 rounded-xl border cursor-pointer text-sm ${
                    checked
                      ? "border-violet-600 bg-violet-50 font-semibold text-violet-900"
                      : "border-slate-200 bg-white text-slate-800"
                  }`}
                >
                  <input
                    type={isMulti ? "checkbox" : "radio"}
                    name={`q-${currentQuestion.index}`}
                    checked={checked}
                    onChange={() =>
                      isMulti
                        ? toggleMulti(currentQuestion.index, option)
                        : selectSingle(currentQuestion.index, option)
                    }
                    className="accent-violet-600 w-4 h-4"
                  />
                  <span>{option}</span>
                </label>
              );
            })}
          </div>

          {/* Question Navigation */}
          <div className="flex flex-wrap items-center justify-between gap-3 pt-3 border-t border-slate-100">
            <button
              type="button"
              className="secondary-button"
              disabled={position === 0 || submitting}
              onClick={() => setPosition((p) => Math.max(0, p - 1))}
            >
              Previous
            </button>

            <div className="flex flex-wrap gap-1.5">
              {session.questions.map((q, idx) => {
                const val = answers[String(q.index)];
                const hasAns = Array.isArray(val) ? val.length > 0 : Boolean(val);
                return (
                  <button
                    key={q.index}
                    type="button"
                    onClick={() => setPosition(idx)}
                    className={`w-8 h-8 rounded-lg text-xs font-bold border cursor-pointer ${
                      idx === position
                        ? "border-violet-600 bg-violet-600 text-white"
                        : hasAns
                        ? "border-emerald-300 bg-emerald-50 text-emerald-800"
                        : "border-slate-200 bg-white text-slate-600"
                    }`}
                  >
                    {idx + 1}
                  </button>
                );
              })}
            </div>

            {position < session.questions.length - 1 ? (
              <button
                type="button"
                className="primary-button compact"
                disabled={submitting}
                onClick={() => setPosition((p) => Math.min(session.questions.length - 1, p + 1))}
              >
                Next
              </button>
            ) : (
              <button
                type="button"
                className="primary-button compact"
                disabled={submitting}
                onClick={() => void handleSubmit()}
              >
                {submitting ? "Submitting..." : "Submit Quiz"}
              </button>
            )}
          </div>
        </section>
      )}
    </div>
  );
}
