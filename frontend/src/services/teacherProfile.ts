import { request } from "./api";
import type {
  TeacherProfile,
  UpdateTeacherEmailInput,
  UpdateTeacherPasswordInput,
  UpdateTeacherProfileInput,
} from "../types/teacherProfile";

interface ProfileResponse {
  message?: string;
  profile: TeacherProfile;
}

export const getTeacherProfile = () =>
  request<ProfileResponse>("/api/teacher/profile");

export const updateTeacherProfile = (input: UpdateTeacherProfileInput) =>
  request<ProfileResponse>("/api/teacher/profile", {
    method: "PUT",
    skipLoading: true,
    body: JSON.stringify(input),
  });

export const uploadTeacherAvatar = (file: File) => {
  const formData = new FormData();
  formData.append("avatar", file);
  return request<ProfileResponse>("/api/teacher/profile/avatar", {
    method: "POST",
    skipLoading: true,
    body: formData,
  });
};

export const deleteTeacherAvatar = () =>
  request<ProfileResponse>("/api/teacher/profile/avatar", {
    method: "DELETE",
    skipLoading: true,
  });

export const updateTeacherEmail = (input: UpdateTeacherEmailInput) =>
  request<ProfileResponse>("/api/teacher/profile/email", {
    method: "PUT",
    skipLoading: true,
    body: JSON.stringify(input),
  });

export const updateTeacherPassword = (input: UpdateTeacherPasswordInput) =>
  request<{ message: string }>("/api/teacher/profile/password", {
    method: "PUT",
    skipLoading: true,
    body: JSON.stringify(input),
  });
