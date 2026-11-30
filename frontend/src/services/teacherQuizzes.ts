import { request } from "./api";
import type {
  TeacherQuizDetailPayload,
  TeacherQuizDifficulty,
  TeacherQuizQuestion,
  TeacherQuizQuestionType,
  TeacherQuizSummary,
} from "../types/teacherQuiz";

export const generateTeacherQuizQuestions = (input: {
  classroom_id: number;
  classroom_material_id: number;
  question_types: TeacherQuizQuestionType[];
  question_count: number;
  difficulty: TeacherQuizDifficulty;
}) =>
  request<{ questions: TeacherQuizQuestion[] }>("/api/teacher/quizzes/generate", {
    method: "POST",
    skipLoading: true,
    signal: AbortSignal.timeout(120000),
    body: JSON.stringify(input),
  });

export const listTeacherQuizzes = (params: { classroom_id?: number; status?: string } = {}) => {
  const query = new URLSearchParams();
  if (params.classroom_id) query.set("classroom_id", String(params.classroom_id));
  if (params.status) query.set("status", params.status);
  const qs = query.toString();
  return request<{ quizzes: TeacherQuizSummary[] }>(`/api/teacher/quizzes${qs ? `?${qs}` : ""}`);
};

export const createTeacherQuiz = (input: {
  title: string;
  classroom_id: number;
  classroom_material_id: number;
  instructions: string | null;
  question_types: TeacherQuizQuestionType[];
  question_count: number;
  difficulty: TeacherQuizDifficulty;
  time_limit_minutes: number | null;
  allowed_attempts: number;
  starts_at: string | null;
  due_at: string;
  shuffle_questions: boolean;
  shuffle_choices: boolean;
  publish: boolean;
  questions: TeacherQuizQuestion[];
}) =>
  request<{ message: string; quiz: TeacherQuizSummary }>("/api/teacher/quizzes", {
    method: "POST",
    skipLoading: true,
    body: JSON.stringify(input),
  });

export const getTeacherQuiz = (id: number) =>
  request<TeacherQuizDetailPayload>(`/api/teacher/quizzes/${id}`);

export const updateTeacherQuiz = (
  id: number,
  input: {
    title: string;
    instructions: string | null;
    time_limit_minutes: number | null;
    allowed_attempts: number;
    starts_at: string | null;
    due_at: string;
    shuffle_questions: boolean;
    shuffle_choices: boolean;
  }
) =>
  request<{ message: string; quiz: TeacherQuizSummary }>(`/api/teacher/quizzes/${id}`, {
    method: "PUT",
    skipLoading: true,
    body: JSON.stringify(input),
  });

export const publishTeacherQuiz = (id: number) =>
  request<{ message: string; quiz: TeacherQuizSummary }>(`/api/teacher/quizzes/${id}/publish`, {
    method: "POST",
    skipLoading: true,
  });

export const closeTeacherQuiz = (id: number) =>
  request<{ message: string; quiz: TeacherQuizSummary }>(`/api/teacher/quizzes/${id}/close`, {
    method: "POST",
    skipLoading: true,
  });

export const deleteTeacherQuiz = (id: number) =>
  request<void>(`/api/teacher/quizzes/${id}`, {
    method: "DELETE",
    skipLoading: true,
  });
