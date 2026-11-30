import { useEffect, useState, type FormEvent } from "react";
import { ArrowLeft, CheckCircle2, RefreshCw, Sparkles } from "lucide-react";
import { Link, useNavigate, useSearchParams } from "react-router-dom";
import { ApiError } from "../services/api";
import { listClassroomMaterials } from "../services/classroomMaterials";
import { listTeacherClassrooms } from "../services/teacherClassrooms";
import { createTeacherQuiz, generateTeacherQuizQuestions } from "../services/teacherQuizzes";
import type { ClassroomMaterial } from "../types/classroomMaterial";
import type { TeacherClassroom } from "../types/teacherClassroom";
import type {
  TeacherQuizDifficulty,
  TeacherQuizQuestion,
  TeacherQuizQuestionType,
} from "../types/teacherQuiz";

function defaultDeadlineValue(): string {
  const d = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000);
  d.setMinutes(0, 0, 0);
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

export function TeacherCreateQuizPage() {
  const navigate = useNavigate();
  const [params] = useSearchParams();
  const presetClassroom = Number(params.get("classroom_id"));
  const initialClassroomId = Number.isSafeInteger(presetClassroom) && presetClassroom > 0 ? presetClassroom : "";

  const [classrooms, setClassrooms] = useState<TeacherClassroom[]>([]);
  const [materials, setMaterials] = useState<ClassroomMaterial[]>([]);
  const [loadingMaterials, setLoadingMaterials] = useState(false);

  // Form config
  const [title, setTitle] = useState("");
  const [classroomId, setClassroomId] = useState<number | "">(initialClassroomId);
  const [materialId, setMaterialId] = useState<number | "">("");
  const [instructions, setInstructions] = useState("");
  const [questionTypes, setQuestionTypes] = useState<TeacherQuizQuestionType[]>(["multiple_choice"]);
  const [questionCount, setQuestionCount] = useState("10");
  const [difficulty, setDifficulty] = useState<TeacherQuizDifficulty>("medium");
  const [timeLimit, setTimeLimit] = useState("");
  const [allowedAttempts, setAllowedAttempts] = useState("1");
  const [startsAt, setStartsAt] = useState("");
  const [dueAt, setDueAt] = useState(defaultDeadlineValue);
  const [shuffleQuestions, setShuffleQuestions] = useState(false);
  const [shuffleChoices, setShuffleChoices] = useState(false);

  // AI generation & preview state
  const [generating, setGenerating] = useState(false);
  const [saving, setSaving] = useState(false);
  const [questions, setQuestions] = useState<TeacherQuizQuestion[] | null>(null);
  const [error, setError] = useState("");

  useEffect(() => {
    void listTeacherClassrooms({ status: "active" })
      .then((res) => setClassrooms(res.classrooms))
      .catch(() => setError("Could not load your classrooms."));
  }, []);

  useEffect(() => {
    if (!classroomId) {
      setMaterials([]);
      setMaterialId("");
      return;
    }
    setLoadingMaterials(true);
    setMaterialId("");
    setQuestions(null);
    void listClassroomMaterials(Number(classroomId))
      .then((res) => setMaterials(res.materials))
      .catch(() => setError("Could not load materials for this classroom."))
      .finally(() => setLoadingMaterials(false));
  }, [classroomId]);

  const toggleType = (type: TeacherQuizQuestionType) => {
    setQuestionTypes((prev) =>
      prev.includes(type) ? (prev.length > 1 ? prev.filter((t) => t !== type) : prev) : [...prev, type]
    );
  };

  const firstError = (err: unknown, fallback: string) => {
    if (err instanceof ApiError) {
      return Object.values(err.errors).flat()[0] || err.message;
    }
    return err instanceof Error ? err.message : fallback;
  };

  const validateConfig = (): boolean => {
    if (!title.trim()) {
      setError("Quiz title is required.");
      return false;
    }
    if (!classroomId) {
      setError("Select a classroom.");
      return false;
    }
    if (!materialId) {
      setError("Select a learning material from the classroom.");
      return false;
    }
    const count = Number(questionCount);
    if (!Number.isInteger(count) || count < 1 || count > 30) {
      setError("Number of questions must be between 1 and 30.");
      return false;
    }
    if (count < questionTypes.length) {
      setError("Number of questions must be at least the number of selected question types.");
      return false;
    }
    if (!dueAt) {
      setError("Deadline is required.");
      return false;
    }
    if (startsAt && new Date(dueAt).getTime() <= new Date(startsAt).getTime()) {
      setError("Deadline must be later than the start date and time.");
      return false;
    }
    return true;
  };

  const handleGenerate = async (event?: FormEvent) => {
    event?.preventDefault();
    if (generating || !validateConfig()) return;
    setGenerating(true);
    setError("");
    try {
      const res = await generateTeacherQuizQuestions({
        classroom_id: Number(classroomId),
        classroom_material_id: Number(materialId),
        question_types: questionTypes,
        question_count: Number(questionCount),
        difficulty,
      });
      setQuestions(res.questions);
    } catch (err) {
      setError(firstError(err, "AI could not generate quiz questions. Please retry."));
    } finally {
      setGenerating(false);
    }
  };

  const handleSave = async (publish: boolean) => {
    if (!questions || saving || !validateConfig()) return;
    setSaving(true);
    setError("");
    try {
      const res = await createTeacherQuiz({
        title: title.trim(),
        classroom_id: Number(classroomId),
        classroom_material_id: Number(materialId),
        instructions: instructions.trim() || null,
        question_types: questionTypes,
        question_count: Number(questionCount),
        difficulty,
        time_limit_minutes: timeLimit ? Number(timeLimit) : null,
        allowed_attempts: Number(allowedAttempts),
        starts_at: startsAt ? new Date(startsAt).toISOString() : null,
        due_at: new Date(dueAt).toISOString(),
        shuffle_questions: shuffleQuestions,
        shuffle_choices: shuffleChoices,
        publish,
        questions,
      });
      navigate(`/teacher/quizzes/${res.quiz.id}`, { replace: true });
    } catch (err) {
      setError(firstError(err, "Could not save quiz."));
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="page feature-page">
      <Link to={classroomId ? `/teacher/classrooms/${classroomId}?tab=quizzes` : "/teacher/classrooms"} className="text-action mb-2">
        <ArrowLeft className="w-4 h-4 mr-1" aria-hidden="true" /> Back to Classroom
      </Link>

      <div className="page-heading">
        <div>
          <p>
            AI-Powered Quiz Creation
            {initialClassroomId && classrooms.find((c) => c.id === initialClassroomId)
              ? ` · ${classrooms.find((c) => c.id === initialClassroomId)?.name}`
              : ""}
          </p>
          <h1>Create & Assign Quiz</h1>
        </div>
      </div>

      {error && <p className="form-error mb-4" role="alert">{error}</p>}

      <form className="study-result mt-0 space-y-5" onSubmit={(e) => void handleGenerate(e)} noValidate>
        <div className="standard-form">
          <label>
            Quiz Title *
            <input
              required
              maxLength={200}
              placeholder="e.g., Chapter 3 Cell Biology Quiz"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              disabled={generating || saving}
            />
          </label>

          <div className={initialClassroomId ? "grid gap-4" : "grid gap-4 sm:grid-cols-2"}>
            {!initialClassroomId && (
              <label>
                Classroom *
                <select
                  required
                  value={classroomId}
                  onChange={(e) => setClassroomId(e.target.value ? Number(e.target.value) : "")}
                  disabled={generating || saving}
                >
                  <option value="">Select a classroom</option>
                  {classrooms.map((c) => (
                    <option key={c.id} value={c.id}>{c.name} ({c.subject})</option>
                  ))}
                </select>
              </label>
            )}

            <label>
              Learning Material *
              <select
                required
                value={materialId}
                onChange={(e) => {
                  setMaterialId(e.target.value ? Number(e.target.value) : "");
                  setQuestions(null);
                }}
                disabled={!classroomId || loadingMaterials || generating || saving}
              >
                <option value="">
                  {loadingMaterials
                    ? "Loading materials..."
                    : classroomId
                    ? "Select a classroom material"
                    : "Choose a classroom first"}
                </option>
                {materials.map((m) => (
                  <option key={m.id} value={m.id}>
                    {m.title} ({m.file_type.toUpperCase()})
                  </option>
                ))}
              </select>
            </label>
          </div>

          <label>
            Instructions (optional)
            <textarea
              rows={2}
              maxLength={2000}
              placeholder="Guidance or reminders for students before they start..."
              value={instructions}
              onChange={(e) => setInstructions(e.target.value)}
              disabled={generating || saving}
            />
          </label>

          <div>
            <span className="block text-sm font-medium mb-2">Question Types * (AI generates all questions)</span>
            <div className="flex flex-wrap gap-2">
              {([
                { id: "multiple_choice", label: "Multiple Choice" },
                { id: "multiple_answer", label: "Multiple Answer" },
                { id: "true_false", label: "True or False" },
              ] as { id: TeacherQuizQuestionType; label: string }[]).map((item) => {
                const active = questionTypes.includes(item.id);
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => toggleType(item.id)}
                    disabled={generating || saving}
                    className={`px-3.5 py-2 rounded-xl border text-xs font-semibold cursor-pointer ${
                      active
                        ? "border-violet-600 bg-violet-600 text-white"
                        : "border-violet-200 bg-white text-slate-700"
                    }`}
                  >
                    {item.label}
                  </button>
                );
              })}
            </div>
          </div>

          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <label>
              Questions (1–30) *
              <input
                type="number"
                min={1}
                max={30}
                required
                value={questionCount}
                onChange={(e) => setQuestionCount(e.target.value)}
                disabled={generating || saving}
              />
            </label>

            <label>
              Difficulty *
              <select
                value={difficulty}
                onChange={(e) => setDifficulty(e.target.value as TeacherQuizDifficulty)}
                disabled={generating || saving}
              >
                <option value="easy">Easy</option>
                <option value="medium">Medium</option>
                <option value="hard">Hard</option>
                <option value="mixed">Mixed</option>
              </select>
            </label>

            <label>
              Time Limit (min, optional)
              <input
                type="number"
                min={1}
                max={240}
                placeholder="No limit"
                value={timeLimit}
                onChange={(e) => setTimeLimit(e.target.value)}
                disabled={generating || saving}
              />
            </label>

            <label>
              Allowed Attempts *
              <input
                type="number"
                min={1}
                max={20}
                required
                value={allowedAttempts}
                onChange={(e) => setAllowedAttempts(e.target.value)}
                disabled={generating || saving}
              />
            </label>
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <label>
              Start Date & Time (optional)
              <input
                type="datetime-local"
                value={startsAt}
                onChange={(e) => setStartsAt(e.target.value)}
                disabled={generating || saving}
              />
            </label>

            <label>
              Deadline *
              <input
                type="datetime-local"
                required
                value={dueAt}
                onChange={(e) => setDueAt(e.target.value)}
                disabled={generating || saving}
              />
            </label>
          </div>

          <div className="flex flex-wrap gap-6">
            <label className="preference-toggle mt-0">
              <input
                type="checkbox"
                checked={shuffleQuestions}
                onChange={(e) => setShuffleQuestions(e.target.checked)}
                disabled={generating || saving}
              />
              <span>Shuffle questions</span>
            </label>
            <label className="preference-toggle mt-0">
              <input
                type="checkbox"
                checked={shuffleChoices}
                onChange={(e) => setShuffleChoices(e.target.checked)}
                disabled={generating || saving}
              />
              <span>Shuffle answer choices</span>
            </label>
          </div>
        </div>

        <div className="dialog-actions pt-2">
          <button type="submit" className="primary-button" disabled={generating || saving}>
            <Sparkles aria-hidden="true" />
            <span>{generating ? "Generating Questions with AI…" : questions ? "Regenerate Questions" : "Generate Questions with AI"}</span>
          </button>
        </div>
      </form>

      {/* AI Generated Preview */}
      {questions && (
        <section className="study-result mt-6" aria-label="AI Generated Quiz Preview">
          <div className="section-heading flex-wrap gap-2">
            <div>
              <h2 className="m-0">Generated Quiz Preview ({questions.length} Questions)</h2>
              <p className="storage-note m-0">Review the AI-generated questions below before publishing to your classroom.</p>
            </div>
            <button
              type="button"
              className="secondary-button"
              disabled={generating || saving}
              onClick={() => void handleGenerate()}
            >
              <RefreshCw className={generating ? "animate-spin" : ""} aria-hidden="true" />
              <span>Regenerate</span>
            </button>
          </div>

          <div className="space-y-3 mt-4">
            {questions.map((q, idx) => (
              <article key={idx} className="p-4 rounded-xl border border-violet-100 bg-violet-50/30">
                <div className="flex items-center justify-between gap-2 mb-1">
                  <strong className="text-sm text-slate-900">
                    {idx + 1}. {q.prompt}
                  </strong>
                  <span className="px-2 py-0.5 rounded bg-violet-100 text-violet-800 text-[11px] font-semibold uppercase shrink-0">
                    {q.type.replace("_", " ")}
                  </span>
                </div>
                <ul className="list-none p-0 m-0 my-2 space-y-1 text-xs">
                  {q.options.map((opt) => {
                    const isAnswer = q.answers.includes(opt);
                    return (
                      <li
                        key={opt}
                        className={`px-2.5 py-1.5 rounded-lg border ${
                          isAnswer
                            ? "border-emerald-300 bg-emerald-50 text-emerald-900 font-semibold"
                            : "border-slate-200 bg-white text-slate-700"
                        }`}
                      >
                        {opt} {isAnswer && "✓"}
                      </li>
                    );
                  })}
                </ul>
                <p className="m-0 text-xs text-slate-600">
                  <strong>Explanation:</strong> {q.explanation}
                </p>
              </article>
            ))}
          </div>

          <div className="dialog-actions mt-5">
            <button
              type="button"
              className="primary-button"
              disabled={saving || generating}
              onClick={() => void handleSave(true)}
            >
              <CheckCircle2 aria-hidden="true" />
              <span>{saving ? "Publishing..." : "Publish Quiz"}</span>
            </button>
            <button
              type="button"
              className="secondary-button"
              disabled={saving || generating}
              onClick={() => void handleSave(false)}
            >
              <span>Save as Draft</span>
            </button>
          </div>
        </section>
      )}
    </div>
  );
}
