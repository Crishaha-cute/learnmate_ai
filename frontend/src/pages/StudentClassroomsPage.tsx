import { useCallback, useEffect, useState, type FormEvent } from "react";
import { ArrowLeft, GraduationCap, Plus } from "lucide-react";
import { Link, useParams } from "react-router-dom";
import { ClassroomMaterialsSection } from "../components/ClassroomMaterialsSection";
import { AssignedQuizzesSection } from "../components/AssignedQuizzesSection";
import { ApiError, request } from "../services/api";

interface StudentClassroom {
  id: number;
  name: string;
  subject: string | null;
  section: string | null;
  teacher_name: string;
  enrolled_at: string | null;
}

export function StudentClassroomsPage() {
  const { id } = useParams();
  const classroomId = id ? Number(id) : null;
  const [classrooms, setClassrooms] = useState<StudentClassroom[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [joinCode, setJoinCode] = useState("");
  const [joining, setJoining] = useState(false);
  const [joinStatus, setJoinStatus] = useState<{ type: "ok" | "err"; text: string } | null>(null);

  const loadClassrooms = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const res = await request<{ classrooms: StudentClassroom[] }>("/api/student/classrooms");
      setClassrooms(res.classrooms);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not load your classrooms.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadClassrooms();
  }, [loadClassrooms]);

  const handleJoin = async (event: FormEvent) => {
    event.preventDefault();
    if (joining) return;
    const code = joinCode.trim().toUpperCase();
    if (!code) {
      setJoinStatus({ type: "err", text: "Enter a classroom join code." });
      return;
    }
    setJoining(true);
    setJoinStatus(null);
    try {
      const res = await request<{ message: string; classroom: StudentClassroom }>("/api/student/classrooms/join", {
        method: "POST",
        skipLoading: true,
        body: JSON.stringify({ join_code: code }),
      });
      setJoinCode("");
      setJoinStatus({ type: "ok", text: res.message || `Joined ${res.classroom.name}.` });
      await loadClassrooms();
    } catch (err) {
      const msg =
        err instanceof ApiError
          ? Object.values(err.errors).flat()[0] || err.message
          : err instanceof Error
          ? err.message
          : "Could not join classroom.";
      setJoinStatus({ type: "err", text: msg });
    } finally {
      setJoining(false);
    }
  };

  if (classroomId !== null && Number.isSafeInteger(classroomId) && classroomId > 0) {
    const current = classrooms.find((c) => c.id === classroomId);
    return (
      <div className="page feature-page">
        <Link to="/classrooms" className="text-action mb-2">
          <ArrowLeft className="w-4 h-4 mr-1" aria-hidden="true" /> Back to My Classrooms
        </Link>
        <div className="page-heading">
          <div>
            <p>{current?.subject || "Classroom"}{current?.section ? ` · ${current.section}` : ""}</p>
            <h1>{current?.name || "Classroom Materials"}</h1>
          </div>
        </div>
        <ClassroomMaterialsSection classroomId={classroomId} />
        <AssignedQuizzesSection classroomId={classroomId} />
      </div>
    );
  }

  return (
    <div className="page feature-page">
      <div className="page-heading">
        <div>
          <p>Learning</p>
          <h1>My Classrooms</h1>
        </div>
      </div>

      <section className="study-result mt-0 mb-5" aria-label="Join a classroom">
        <h2 className="mt-0">Join a Classroom</h2>
        <form className="flex flex-wrap items-center gap-2" onSubmit={(e) => void handleJoin(e)} noValidate>
          <input
            type="text"
            maxLength={16}
            value={joinCode}
            onChange={(e) => setJoinCode(e.target.value.toUpperCase())}
            placeholder="Enter join code (e.g. BIO101A)"
            aria-label="Classroom join code"
            className="flex-1 min-w-[200px] min-h-[44px] px-3 rounded-xl border border-violet-200 bg-white text-sm font-mono uppercase"
            disabled={joining}
          />
          <button type="submit" className="primary-button compact" disabled={joining}>
            <Plus aria-hidden="true" />
            <span>{joining ? "Joining..." : "Join Classroom"}</span>
          </button>
        </form>
        {joinStatus && (
          <p role="status" className={`mt-2 mb-0 text-sm font-medium ${joinStatus.type === "err" ? "text-rose-700" : "text-emerald-700"}`}>
            {joinStatus.text}
          </p>
        )}
      </section>

      {error && <p className="form-error mb-3" role="alert">{error}</p>}

      {loading ? (
        <div className="space-y-3" aria-hidden="true">
          <div className="h-20 rounded-xl bg-violet-50 animate-pulse" />
          <div className="h-20 rounded-xl bg-violet-50 animate-pulse" />
        </div>
      ) : classrooms.length > 0 ? (
        <div className="grid gap-3 sm:grid-cols-2">
          {classrooms.map((c) => (
            <Link
              key={c.id}
              to={`/classrooms/${c.id}`}
              className="p-4 rounded-2xl border border-violet-100 bg-white shadow-sm hover:border-violet-300 transition block"
            >
              <h2 className="m-0 text-base font-bold text-slate-900">{c.name}</h2>
              <p className="m-0 mt-1 text-xs text-violet-700 font-medium">
                {[c.subject, c.section].filter(Boolean).join(" · ") || "Classroom"}
              </p>
              <p className="m-0 mt-2 text-xs text-slate-500">Teacher: {c.teacher_name}</p>
            </Link>
          ))}
        </div>
      ) : (
        <section className="study-result empty-state">
          <GraduationCap aria-hidden="true" />
          <h2>No classrooms yet</h2>
          <p className="text-sm text-slate-500">Enter a join code from your teacher above to access shared learning materials.</p>
        </section>
      )}
    </div>
  );
}
