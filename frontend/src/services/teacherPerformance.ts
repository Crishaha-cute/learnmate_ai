import { request } from "./api";
import type {
  MaterialPerformanceDetailPayload,
  PerformanceOverviewPayload,
  StudentPerformanceDetailPayload,
} from "../types/teacherPerformance";

export interface PerformanceFilterParams {
  classroom_id?: number;
  material_id?: number;
  student_id?: number;
  question_type?: "multiple_choice" | "multiple_answer" | "true_false";
  date_from?: string;
  date_to?: string;
}

function buildQuery(params: PerformanceFilterParams): string {
  const query = new URLSearchParams();
  if (params.classroom_id) query.set("classroom_id", String(params.classroom_id));
  if (params.material_id) query.set("material_id", String(params.material_id));
  if (params.student_id) query.set("student_id", String(params.student_id));
  if (params.question_type) query.set("question_type", params.question_type);
  if (params.date_from) query.set("date_from", params.date_from);
  if (params.date_to) query.set("date_to", params.date_to);
  const qs = query.toString();
  return qs ? `?${qs}` : "";
}

export const getTeacherPerformanceOverview = (params: PerformanceFilterParams = {}) =>
  request<PerformanceOverviewPayload>(`/api/teacher/performance/overview${buildQuery(params)}`);

export const getClassroomPerformance = (classroomId: number, params: Omit<PerformanceFilterParams, "classroom_id"> = {}) =>
  request<PerformanceOverviewPayload>(`/api/teacher/classrooms/${classroomId}/performance${buildQuery(params)}`);

export const getMaterialPerformance = (materialId: number) =>
  request<MaterialPerformanceDetailPayload>(`/api/teacher/materials/${materialId}/performance`);

export const getStudentPerformance = (studentId: number) =>
  request<StudentPerformanceDetailPayload>(`/api/teacher/students/${studentId}/performance`);
