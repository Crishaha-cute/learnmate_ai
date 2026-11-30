import { useState, type FormEvent } from "react";
import { GraduationCap, Plus } from "lucide-react";
import { Link, useSearchParams } from "react-router-dom";
import { Modal } from "../components/Modal";
import { useStudentClassrooms } from "../hooks/useStudentClassrooms";
import { ApiError } from "../services/api";
import { joinStudentClassroom, notifyClassroomsUpdated } from "../services/studentClassrooms";

function formatDate(iso: string | null): string {
  if (!iso) return "—";
  const d = new Date(iso);
  return Number.isNaN(d.getTime())
    ? "—"
    : d.toLocaleDateString(undefined, { month: "short", day: "numeric", year: "numeric" });
}

export function StudentClassroomsPage() {
  const [params, setParams] = useSearchParams();
  const { classrooms, loading, error, refresh } = useStudentClassrooms();
  const [modalOpen, setModalOpen] = useState(params.get("join") === "1");
  const [joinCode, setJoinCode] = useState("");
  const [joining, setJoining] = useState(false);
  const [modalError, setModalError] = useState("");
  const [notice, setNotice] = useState("");

  const openModal = () => {
    setJoinCode("");
    setModalError("");
    setModalOpen(true);
  };

  const closeModal = () => {
    if (joining) return;
    setModalOpen(false);
    setModalError("");
    if (params.get("join") === "1") {
      params.delete("join");
      setParams(params, { replace: true });
    }
  };

  const handleJoin = async (event: FormEvent) => {
    event.preventDefault();
    if (joining) return;
    const code = joinCode.trim().toUpperCase();
    if (!code) {
      setModalError("Enter a classroom join code.");
      return;
    }

    setJoining(true);
    setModalError("");
    try {
      const res = await joinStudentClassroom(code);
      setNotice(res.message || `Joined ${res.classroom.name}.`);
      setModalOpen(false);
      if (params.get("join") === "1") {
        params.delete("join");
        setParams(params, { replace: true });
      }
      notifyClassroomsUpdated();
      await refresh();
    } catch (err) {
      const msg =
        err instanceof ApiError
          ? Object.values(err.errors).flat()[0] || err.message
          : err instanceof Error
          ? err.message
          : "Could not join classroom.";
      setModalError(msg);
    } finally {
      setJoining(false);
    }
  };

  return (
    <div className="page feature-page">
      <div className="page-heading">
        <div>
          <p>Learning</p>
          <h1>My Classrooms</h1>
        </div>
        <button type="button" className="primary-button compact" onClick={openModal}>
          <Plus aria-hidden="true" />
          <span>Join Classroom</span>
        </button>
      </div>

      {notice && <p className="notice" role="status">{notice}</p>}
      {error && <p className="form-error mb-3" role="alert">{error}</p>}

      {loading ? (
        <div className="grid gap-3 sm:grid-cols-2" aria-hidden="true">
          <div className="h-32 rounded-2xl bg-violet-50 animate-pulse" />
          <div className="h-32 rounded-2xl bg-violet-50 animate-pulse" />
        </div>
      ) : classrooms.length > 0 ? (
        <div className="grid gap-4 sm:grid-cols-2">
          {classrooms.map((c) => (
            <Link
              key={c.id}
              to={`/student/classrooms/${c.id}`}
              className="p-5 rounded-2xl border border-violet-100 bg-white shadow-sm hover:border-violet-300 transition flex flex-col justify-between gap-3"
            >
              <div>
                <h2 className="m-0 text-base font-bold text-slate-900">{c.name}</h2>
                <p className="m-0 mt-1 text-xs text-violet-700 font-medium">
                  {[c.subject, c.section].filter(Boolean).join(" · ") || "Classroom"}
                </p>
              </div>
              <div className="pt-2 border-t border-slate-100 flex items-center justify-between text-xs text-slate-500">
                <span>Teacher: <strong className="text-slate-700">{c.teacher_name}</strong></span>
                <span>Joined {formatDate(c.enrolled_at)}</span>
              </div>
            </Link>
          ))}
        </div>
      ) : (
        <section className="study-result empty-state">
          <GraduationCap aria-hidden="true" />
          <h2>No classrooms yet</h2>
          <p className="text-sm text-slate-500 mb-4">
            Enter a classroom join code from your teacher to access shared materials and assigned quizzes.
          </p>
          <button type="button" className="primary-button compact" onClick={openModal}>
            <Plus aria-hidden="true" />
            <span>Join Classroom</span>
          </button>
        </section>
      )}

      {modalOpen && (
        <Modal title="Join Classroom" onClose={closeModal}>
          <form className="standard-form" onSubmit={(e) => void handleJoin(e)} noValidate>
            <p className="storage-note m-0">
              Ask your teacher for the classroom join code and enter it below.
            </p>
            {modalError && <p className="form-error m-0" role="alert">{modalError}</p>}
            <label>
              Classroom Join Code *
              <input
                type="text"
                required
                maxLength={16}
                autoFocus
                placeholder="e.g., BIO101A"
                value={joinCode}
                onChange={(e) => setJoinCode(e.target.value.toUpperCase())}
                disabled={joining}
                className="font-mono uppercase tracking-wider"
              />
            </label>
            <div className="dialog-actions">
              <button type="submit" className="primary-button" disabled={joining}>
                {joining ? "Joining..." : "Join"}
              </button>
              <button type="button" className="secondary-button" disabled={joining} onClick={closeModal}>
                Cancel
              </button>
            </div>
          </form>
        </Modal>
      )}
    </div>
  );
}
