import { request } from "./api";
import type { AppNotification, NotificationOpenResponse, NotificationsListResponse } from "../types/notifications";

export function listNotifications(params: { filter?: "all" | "unread"; page?: number; perPage?: number } = {}) {
  const query = new URLSearchParams();
  if (params.filter) query.set("filter", params.filter);
  if (params.page) query.set("page", String(params.page));
  if (params.perPage) query.set("per_page", String(params.perPage));
  const suffix = query.toString() ? `?${query.toString()}` : "";
  return request<NotificationsListResponse>(`/api/notifications${suffix}`);
}

export function getUnreadNotificationCount() {
  return request<{ unread_count: number }>("/api/notifications/unread-count");
}

export function markNotificationRead(id: string) {
  return request<{ notification: AppNotification; unread_count: number }>(`/api/notifications/${encodeURIComponent(id)}/read`, {
    method: "POST",
    skipLoading: true,
  });
}

export function markAllNotificationsRead() {
  return request<{ message: string; unread_count: number }>("/api/notifications/read-all", {
    method: "POST",
    skipLoading: true,
  });
}

export function deleteNotification(id: string) {
  return request<void>(`/api/notifications/${encodeURIComponent(id)}`, {
    method: "DELETE",
    skipLoading: true,
  });
}

export function clearReadNotifications() {
  return request<{ message: string; unread_count: number }>("/api/notifications/read", {
    method: "DELETE",
    skipLoading: true,
  });
}

export function openNotification(id: string) {
  return request<NotificationOpenResponse>(`/api/notifications/${encodeURIComponent(id)}/open`, {
    skipLoading: true,
  });
}
