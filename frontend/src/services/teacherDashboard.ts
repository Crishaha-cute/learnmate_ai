import { request } from "./api";
import type { TeacherDashboardPayload } from "../types/teacherDashboard";

export const getTeacherDashboard = () =>
  request<TeacherDashboardPayload>("/api/teacher/dashboard");
