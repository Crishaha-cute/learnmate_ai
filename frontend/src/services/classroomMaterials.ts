import { ApiError, apiUrl, initializeCsrf, request } from "./api";
import type {
  ClassroomMaterial,
  ClassroomMaterialFileType,
  ClassroomMaterialsListResponse,
} from "../types/classroomMaterial";

export const listClassroomMaterials = (
  classroomId: number,
  params: { search?: string; type?: ClassroomMaterialFileType | "" } = {}
) => {
  const query = new URLSearchParams();
  if (params.search?.trim()) query.set("search", params.search.trim());
  if (params.type) query.set("type", params.type);
  const qs = query.toString();
  return request<ClassroomMaterialsListResponse>(
    `/api/classrooms/${classroomId}/materials${qs ? `?${qs}` : ""}`
  );
};

export const getClassroomMaterial = (id: number) =>
  request<{ material: ClassroomMaterial }>(`/api/materials/${id}`);

export const updateClassroomMaterial = (
  id: number,
  data: { title: string; description: string | null }
) =>
  request<{ message: string; material: ClassroomMaterial }>(`/api/materials/${id}`, {
    method: "PUT",
    skipLoading: true,
    body: JSON.stringify(data),
  });

export const deleteClassroomMaterial = (id: number) =>
  request<void>(`/api/materials/${id}`, {
    method: "DELETE",
    skipLoading: true,
  });

export async function downloadClassroomMaterial(id: number, filename: string): Promise<void> {
  const blob = await request<Blob>(
    `/api/materials/${id}/download`,
    { method: "GET", skipLoading: true },
    true,
    "blob"
  );
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  link.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}

const readCsrfToken = () =>
  document.cookie
    .split("; ")
    .find((cookie) => cookie.startsWith("XSRF-TOKEN="))
    ?.slice("XSRF-TOKEN=".length);

export async function uploadClassroomMaterial(
  classroomId: number,
  input: { title: string; description: string | null; file: File },
  onProgress?: (percent: number) => void
): Promise<{ message: string; material: ClassroomMaterial }> {
  if (!readCsrfToken()) {
    await initializeCsrf();
  }

  const formData = new FormData();
  formData.append("title", input.title);
  if (input.description) formData.append("description", input.description);
  formData.append("file", input.file);

  return new Promise((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhr.open("POST", `${apiUrl}/api/teacher/classrooms/${classroomId}/materials`, true);
    xhr.withCredentials = true;
    xhr.setRequestHeader("Accept", "application/json");
    xhr.setRequestHeader("X-Requested-With", "XMLHttpRequest");
    const token = readCsrfToken();
    if (token) {
      xhr.setRequestHeader("X-XSRF-TOKEN", decodeURIComponent(token));
    }

    xhr.upload.onprogress = (event) => {
      if (event.lengthComputable && onProgress) {
        onProgress(Math.round((event.loaded / event.total) * 100));
      }
    };

    xhr.onload = () => {
      let data: { message?: string; errors?: Record<string, string[]>; material?: ClassroomMaterial } | null = null;
      try {
        data = JSON.parse(xhr.responseText);
      } catch {
        data = null;
      }

      if (xhr.status >= 200 && xhr.status < 300 && data?.material) {
        resolve({ message: data.message ?? "Material uploaded.", material: data.material });
        return;
      }

      reject(
        new ApiError(
          data?.message ?? "Could not upload learning material.",
          xhr.status,
          data?.errors ?? {}
        )
      );
    };

    xhr.onerror = () => {
      reject(new ApiError("Could not reach LearnMate. Check your connection and try again.", 0));
    };

    xhr.send(formData);
  });
}
