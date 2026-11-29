import { request } from "./api";
import type {
  ClassroomDetailPayload,
  ClassroomFormInput,
  ClassroomStudent,
  TeacherClassroom,
} from "../types/teacherClassroom";

export const listTeacherClassrooms = (params: { status?: "active" | "archived" | "all"; search?: string } = {}) => {
  const query = new URLSearchParams();
  if (params.status) query.set("status", params.status);
  if (params.search?.trim()) query.set("search", params.search.trim());
  const qs = query.toString();
  return request<{ classrooms: TeacherClassroom[] }>(`/api/teacher/classrooms${qs ? `?${qs}` : ""}`);
};

export const createTeacherClassroom = (input: ClassroomFormInput) =>
  request<{ message: string; classroom: TeacherClassroom }>("/api/teacher/classrooms", {
    method: "POST",
    skipLoading: true,
    body: JSON.stringify(input),
  });

export const getTeacherClassroom = (id: number) =>
  request<ClassroomDetailPayload>(`/api/teacher/classrooms/${id}`);

export const updateTeacherClassroom = (id: number, input: ClassroomFormInput) =>
  request<{ message: string; classroom: TeacherClassroom }>(`/api/teacher/classrooms/${id}`, {
    method: "PUT",
    skipLoading: true,
    body: JSON.stringify(input),
  });

export const deleteTeacherClassroom = (id: number) =>
  request<void>(`/api/teacher/classrooms/${id}`, {
    method: "DELETE",
    skipLoading: true,
  });

export const archiveTeacherClassroom = (id: number) =>
  request<{ message: string; classroom: TeacherClassroom }>(`/api/teacher/classrooms/${id}/archive`, {
    method: "POST",
    skipLoading: true,
  });

export const restoreTeacherClassroom = (id: number) =>
  request<{ message: string; classroom: TeacherClassroom }>(`/api/teacher/classrooms/${id}/restore`, {
    method: "POST",
    skipLoading: true,
  });

export const regenerateClassroomCode = (id: number) =>
  request<{ message: string; classroom: TeacherClassroom }>(`/api/teacher/classrooms/${id}/regenerate-code`, {
    method: "POST",
    skipLoading: true,
  });

export const disableClassroomCode = (id: number) =>
  request<{ message: string; classroom: TeacherClassroom }>(`/api/teacher/classrooms/${id}/disable-code`, {
    method: "POST",
    skipLoading: true,
  });

export const listClassroomStudents = (id: number) =>
  request<{ students: ClassroomStudent[] }>(`/api/teacher/classrooms/${id}/students`);

export const removeClassroomStudent = (id: number, studentId: number) =>
  request<{ message: string }>(`/api/teacher/classrooms/${id}/students/${studentId}`, {
    method: "DELETE",
    skipLoading: true,
  });
