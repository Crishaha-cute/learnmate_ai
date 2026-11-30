import { request } from "./api";
import type {
  StudentClassmate,
  StudentClassroomDetailPayload,
  StudentClassroomLeaderboardEntry,
  StudentClassroomSummary,
} from "../types/studentClassroom";

export const CLASSROOMS_UPDATED_EVENT = "learnmate:classrooms-updated";

export function notifyClassroomsUpdated() {
  window.dispatchEvent(new Event(CLASSROOMS_UPDATED_EVENT));
}

export const listStudentClassrooms = () =>
  request<{ classrooms: StudentClassroomSummary[] }>("/api/student/classrooms");

export const joinStudentClassroom = (joinCode: string) =>
  request<{ message: string; classroom: StudentClassroomSummary }>("/api/student/classrooms/join", {
    method: "POST",
    skipLoading: true,
    body: JSON.stringify({ join_code: joinCode }),
  });

export const getStudentClassroomDetail = (id: number) =>
  request<StudentClassroomDetailPayload>(`/api/student/classrooms/${id}`);

export const getStudentClassmates = (id: number) =>
  request<{ classmates: StudentClassmate[] }>(`/api/student/classrooms/${id}/classmates`);

export const getStudentClassroomLeaderboard = (id: number) =>
  request<{ leaderboard: StudentClassroomLeaderboardEntry[] }>(
    `/api/student/classrooms/${id}/leaderboard`
  );

export const leaveStudentClassroom = (id: number) =>
  request<{ message: string }>(`/api/student/classrooms/${id}/leave`, {
    method: "DELETE",
    skipLoading: true,
  });
