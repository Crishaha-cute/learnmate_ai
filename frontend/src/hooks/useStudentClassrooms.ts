import { useCallback, useEffect, useState } from "react";
import {
  CLASSROOMS_UPDATED_EVENT,
  listStudentClassrooms,
} from "../services/studentClassrooms";
import type { StudentClassroomSummary } from "../types/studentClassroom";

export function useStudentClassrooms() {
  const [classrooms, setClassrooms] = useState<StudentClassroomSummary[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const refresh = useCallback(async () => {
    try {
      const res = await listStudentClassrooms();
      setClassrooms(res.classrooms);
      setError("");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not load classrooms.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void refresh();
    const onUpdated = () => void refresh();
    window.addEventListener(CLASSROOMS_UPDATED_EVENT, onUpdated);
    return () => window.removeEventListener(CLASSROOMS_UPDATED_EVENT, onUpdated);
  }, [refresh]);

  return { classrooms, loading, error, refresh };
}
