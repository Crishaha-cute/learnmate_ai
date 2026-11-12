import type { ValidationErrors } from "../types/auth";
import { trackLoading } from "./loading";

export class ApiError extends Error {
  status: number;
  errors: ValidationErrors;
  constructor(message: string, status: number, errors: ValidationErrors = {}) { super(message); this.status = status; this.errors = errors; }
}
// In development, the browser reaches Laravel through Vite's same-origin proxy.
// Production can use a configured API origin or a same-origin reverse proxy.
const configuredUrl = import.meta.env.VITE_API_URL ?? "/backend";
export const apiUrl = configuredUrl.replace(/\/$/, "");
const csrfToken = () => document.cookie.split("; ").find(cookie => cookie.startsWith("XSRF-TOKEN="))?.slice("XSRF-TOKEN=".length);

export async function initializeCsrf(): Promise<void> {
  await request<void>("/sanctum/csrf-cookie", { method: "GET" }, false);
}
export async function request<T>(path: string, options: RequestInit & { skipLoading?: boolean } = {}, retryCsrf = true, responseType: "json" | "blob" = "json"): Promise<T> {
  // Page reads and background refreshes use their existing inline feedback.
  const method = (options.method ?? "GET").toUpperCase();
  if ((method === "GET" || method === "HEAD") && responseType !== "blob") {
    return performRequest<T>(path, options, retryCsrf, responseType);
  }
  return options.skipLoading ? performRequest<T>(path, options, retryCsrf, responseType) : trackLoading(() => performRequest<T>(path, options, retryCsrf, responseType));
}

async function performRequest<T>(path: string, options: RequestInit, retryCsrf: boolean, responseType: "json" | "blob"): Promise<T> {
  const headers = new Headers(options.headers);
  headers.set("Accept", "application/json");
  headers.set("X-Requested-With", "XMLHttpRequest");
  if (options.body && !(options.body instanceof FormData)) headers.set("Content-Type", "application/json");
  const token = csrfToken();
  if (token) headers.set("X-XSRF-TOKEN", decodeURIComponent(token));
  let response: Response;
  try {
    response = await fetch(`${apiUrl}${path}`, { ...options, headers, credentials: "include", signal: options.signal ?? AbortSignal.timeout(options.body instanceof FormData ? 60000 : 20000) });
  } catch { throw new ApiError("Could not reach LearnMate. Check your connection and try again.", 0); }
  if (response.status === 419 && retryCsrf) {
    await initializeCsrf();
    return request<T>(path, options, false, responseType);
  }
  if (response.status === 204) return undefined as T;
  if (response.ok && responseType === "blob") return await response.blob() as T;
  const data: unknown = await response.json().catch(() => null);
  if (!response.ok) {
    if (response.status === 401) window.dispatchEvent(new Event("learnmate:session-expired"));
    const payload = data && typeof data === "object" ? data as { message?: unknown; errors?: unknown } : {};
    const errors: ValidationErrors = {};
    if (payload.errors && typeof payload.errors === "object") {
      for (const [key, messages] of Object.entries(payload.errors)) {
        if (Array.isArray(messages) && messages.every(message => typeof message === "string")) errors[key] = messages;
      }
    }
    const message = response.status >= 500 ? "LearnMate is temporarily unavailable. Please try again." : response.status === 429 ? "Too many attempts. Please wait a minute before trying again." : response.status === 419 ? "Your session changed. Please try again." : typeof payload.message === "string" ? payload.message : "The request could not be completed.";
    throw new ApiError(message, response.status, errors);
  }
  return data as T;
}
