import { useMemo, useState, type FormEvent } from "react";
import { ArrowRight, GraduationCap, Plus, Search, X } from "lucide-react";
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
  const [search, setSearch] = useState("");

  const filteredClassrooms = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return classrooms;
    return classrooms.filter(
      (c) =>
        c.name.toLowerCase().includes(q) ||
        (c.subject ?? "").toLowerCase().includes(q) ||
        (c.section ?? "").toLowerCase().includes(q) ||
        c.teacher_name.toLowerCase().includes(q)
    );
  }, [classrooms, search]);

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
    <div className="page max-w-[1040px]">
      <header className="flex items-start justify-between gap-3 mb-5">
        <div className="min-w-0">
          <p className="text-xs font-semibold uppercase tracking-wide text-violet-700 m-0">
            Learning
          </p>
          <h1 className="m-0 mt-0.5 text-2xl sm:text-3xl font-bold tracking-tight text-slate-900">
            My Classrooms
          </h1>
          <p className="text-sm text-slate-500 mt-1 mb-0">
            Access your joined classes, study materials, quizzes, and rankings.
          </p>
        </div>
        <button
          type="button"
          className="primary-button compact !min-h-[36px] !px-3 !py-1.5 text-xs sm:text-sm inline-flex items-center justify-center gap-1.5 shrink-0 whitespace-nowrap mt-0.5"
          onClick={openModal}
        >
          <Plus className="w-3.5 h-3.5 sm:w-4 sm:h-4" aria-hidden="true" />
          <span>Join Classroom</span>
        </button>
      </header>

      {notice && <p className="notice" role="status">{notice}</p>}
      {error && <p className="form-error mb-3" role="alert">{error}</p>}

      {classrooms.length > 0 && (
        <div className="relative mb-5">
          <Search
            className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none"
            aria-hidden="true"
          />
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search classrooms by name, subject, or teacher…"
            aria-label="Search classrooms"
            className="w-full min-h-[44px] pl-10 pr-10 rounded-xl border border-slate-200 bg-white text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none focus:border-violet-500 focus:ring-2 focus:ring-violet-100"
          />
          {search && (
            <button
              type="button"
              aria-label="Clear search"
              onClick={() => setSearch("")}
              className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1.5 rounded-md text-slate-400 hover:text-slate-700 bg-transparent border-0 cursor-pointer"
            >
              <X className="w-4 h-4" aria-hidden="true" />
            </button>
          )}
        </div>
      )}

      {loading ? (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3" aria-hidden="true">
          <div className="h-40 rounded-2xl bg-violet-50 animate-pulse border border-violet-100" />
          <div className="h-40 rounded-2xl bg-violet-50 animate-pulse border border-violet-100" />
          <div className="h-40 rounded-2xl bg-violet-50 animate-pulse border border-violet-100 hidden lg:block" />
        </div>
      ) : filteredClassrooms.length > 0 ? (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {filteredClassrooms.map((c) => (
            <Link
              key={c.id}
              to={`/student/classrooms/${c.id}`}
              className="group p-5 rounded-2xl border border-violet-100 bg-white shadow-sm hover:border-violet-300 hover:shadow-md transition flex flex-col justify-between gap-4 no-underline"
            >
              <div className="min-w-0">
                <div className="flex items-center justify-between gap-2 mb-2">
                  <span className="inline-flex items-center px-2.5 py-0.5 rounded-full bg-violet-50 text-violet-700 text-xs font-semibold truncate max-w-[200px]">
                    {[c.subject, c.section].filter(Boolean).join(" · ") || "Classroom"}
                  </span>
                  <ArrowRight
                    className="w-4 h-4 text-slate-300 group-hover:text-violet-600 group-hover:translate-x-0.5 transition shrink-0"
                    aria-hidden="true"
                  />
                </div>
                <h2 className="m-0 text-base font-bold text-slate-900 line-clamp-1 group-hover:text-violet-800 transition">
                  {c.name}
                </h2>
                <p className="m-0 mt-1.5 text-xs text-slate-500 truncate">
                  Teacher: <strong className="text-slate-700 font-semibold">{c.teacher_name}</strong>
                </p>
              </div>
              <div className="pt-3 border-t border-slate-100 flex items-center justify-between text-xs text-slate-500">
                <span>Joined {formatDate(c.enrolled_at)}</span>
                <span className="font-semibold text-violet-700">Open class</span>
              </div>
            </Link>
          ))}
        </div>
      ) : classrooms.length > 0 ? (
        <div className="rounded-2xl border border-slate-200 bg-white p-8 text-center">
          <Search className="w-8 h-8 text-slate-400 mx-auto mb-2" aria-hidden="true" />
          <h2 className="text-base font-bold text-slate-900 m-0">No matching classrooms</h2>
          <p className="text-sm text-slate-500 mt-1 mb-4">
            Try a different classroom name, subject, or teacher.
          </p>
          <button
            type="button"
            className="secondary-button min-h-[42px]"
            onClick={() => setSearch("")}
          >
            Clear search
          </button>
        </div>
      ) : (
        <div className="rounded-2xl border border-violet-100 bg-white p-8 sm:p-10 text-center shadow-sm">
          <GraduationCap className="w-10 h-10 text-violet-500 mx-auto mb-3" aria-hidden="true" />
          <h2 className="text-lg font-bold text-slate-900 m-0">No classrooms yet</h2>
          <p className="text-sm text-slate-500 max-w-md mx-auto mt-1.5 mb-5">
            Enter a classroom join code from your teacher to access shared materials, assigned quizzes, and leaderboards.
          </p>
          <button
            type="button"
            className="primary-button w-full sm:w-auto min-h-[44px] inline-flex items-center justify-center gap-2"
            onClick={openModal}
          >
            <Plus className="w-4 h-4" aria-hidden="true" />
            <span>Join Classroom</span>
          </button>
        </div>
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
