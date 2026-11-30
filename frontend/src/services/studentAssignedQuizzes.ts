import { request } from "./api";
import type { StudentAssignedQuiz, StudentQuizSession } from "../types/teacherQuiz";

export const listStudentAssignedQuizzes = () =>
  request<{ quizzes: StudentAssignedQuiz[] }>("/api/student/assigned-quizzes");

export const startStudentAssignedQuiz = (assignmentId: number) =>
  request<{ session: StudentQuizSession }>(`/api/student/assigned-quizzes/${assignmentId}/start`, {
    method: "POST",
    skipLoading: true,
  });

export const getStudentAssignedQuizSession = (sessionId: string) =>
  request<{ session: StudentQuizSession }>(`/api/student/assigned-quizzes/sessions/${encodeURIComponent(sessionId)}`);

export const submitStudentAssignedQuiz = (
  assignmentId: number,
  sessionId: string,
  answers: Record<string, string | string[]>
) =>
  request<{ message: string; session: StudentQuizSession }>(`/api/student/assigned-quizzes/${assignmentId}/submit`, {
    method: "POST",
    skipLoading: true,
    body: JSON.stringify({ session_id: sessionId, answers }),
  });
