import { useCallback, useEffect, useRef, useState } from "react";
import {
  Bell,
  BookOpen,
  Check,
  CheckCheck,
  ClipboardCheck,
  GraduationCap,
  Megaphone,
  ShieldAlert,
  Trash2,
  UserPlus,
  X,
} from "lucide-react";
import { useNavigate } from "react-router-dom";
import {
  clearReadNotifications,
  deleteNotification,
  getUnreadNotificationCount,
  listNotifications,
  markAllNotificationsRead,
  markNotificationRead,
  openNotification,
} from "../services/notifications";
import type { AppNotification, NotificationType } from "../types/notifications";

function formatRelativeTime(iso: string | null): string {
  if (!iso) return "";
  const ts = new Date(iso).getTime();
  if (Number.isNaN(ts)) return "";
  const diffSeconds = Math.max(0, Math.floor((Date.now() - ts) / 1000));
  if (diffSeconds < 60) return "Just now";
  const diffMinutes = Math.floor(diffSeconds / 60);
  if (diffMinutes < 60) return `${diffMinutes} minute${diffMinutes === 1 ? "" : "s"} ago`;
  const diffHours = Math.floor(diffMinutes / 60);
  if (diffHours < 24) return `${diffHours} hour${diffHours === 1 ? "" : "s"} ago`;
  const diffDays = Math.floor(diffHours / 24);
  if (diffDays === 1) return "Yesterday";
  if (diffDays < 7) return `${diffDays} days ago`;
  return new Date(iso).toLocaleDateString(undefined, { month: "short", day: "numeric" });
}

function notificationIcon(type: NotificationType) {
  switch (type) {
    case "classroom_material_added":
    case "classroom_material_updated":
    case "classroom_material_removed":
      return { Icon: BookOpen, className: "bg-blue-50 text-blue-600" };
    case "classroom_quiz_published":
    case "classroom_quiz_completed":
      return { Icon: ClipboardCheck, className: "bg-violet-50 text-violet-600" };
    case "classroom_student_joined":
      return { Icon: UserPlus, className: "bg-emerald-50 text-emerald-600" };
    case "classroom_joined":
      return { Icon: GraduationCap, className: "bg-emerald-50 text-emerald-600" };
    case "account_security":
      return { Icon: ShieldAlert, className: "bg-amber-50 text-amber-600" };
    case "system_announcement":
      return { Icon: Megaphone, className: "bg-indigo-50 text-indigo-600" };
    default:
      return { Icon: Bell, className: "bg-slate-100 text-slate-600" };
  }
}

export function NotificationBell() {
  const navigate = useNavigate();
  const containerRef = useRef<HTMLDivElement>(null);

  const [open, setOpen] = useState(false);
  const [filter, setFilter] = useState<"all" | "unread">("all");
  const [items, setItems] = useState<AppNotification[]>([]);
  const [unreadCount, setUnreadCount] = useState(0);
  const [loading, setLoading] = useState(false);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [bulkBusy, setBulkBusy] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  const fetchUnreadCount = useCallback(async () => {
    try {
      const res = await getUnreadNotificationCount();
      setUnreadCount(res.unread_count);
    } catch {
      // Keep previous badge count on transient polling errors.
    }
  }, []);

  const fetchNotifications = useCallback(async (selectedFilter: "all" | "unread") => {
    setLoading(true);
    setError("");
    try {
      const res = await listNotifications({ filter: selectedFilter, perPage: 20 });
      setItems(res.notifications);
      setUnreadCount(res.unread_count);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not load notifications.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void fetchUnreadCount();
    const timer = window.setInterval(() => {
      if (document.visibilityState === "visible") {
        void fetchUnreadCount();
      }
    }, 30000);
    const onVisible = () => {
      if (document.visibilityState === "visible") {
        void fetchUnreadCount();
      }
    };
    document.addEventListener("visibilitychange", onVisible);
    return () => {
      window.clearInterval(timer);
      document.removeEventListener("visibilitychange", onVisible);
    };
  }, [fetchUnreadCount]);

  useEffect(() => {
    if (open) {
      void fetchNotifications(filter);
    }
  }, [open, filter, fetchNotifications]);

  useEffect(() => {
    if (!open) return;
    const onOutsideClick = (event: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(event.target as Node)) {
        setOpen(false);
      }
    };
    const onEscape = (event: KeyboardEvent) => {
      if (event.key === "Escape") setOpen(false);
    };
    document.addEventListener("mousedown", onOutsideClick);
    document.addEventListener("keydown", onEscape);
    return () => {
      document.removeEventListener("mousedown", onOutsideClick);
      document.removeEventListener("keydown", onEscape);
    };
  }, [open]);

  const handleOpenItem = async (item: AppNotification) => {
    if (busyId) return;
    setBusyId(item.id);
    setNotice("");
    setError("");
    try {
      const res = await openNotification(item.id);
      setUnreadCount(res.unread_count);
      setItems((prev) =>
        filter === "unread"
          ? prev.filter((n) => n.id !== item.id)
          : prev.map((n) => (n.id === item.id ? { ...n, read_at: n.read_at ?? new Date().toISOString() } : n))
      );
      if (res.available && res.action_url) {
        setOpen(false);
        navigate(res.action_url);
      } else if (!res.available) {
        setNotice(res.reason || "This resource is no longer available.");
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not open notification.");
    } finally {
      setBusyId(null);
    }
  };

  const handleMarkRead = async (item: AppNotification) => {
    if (busyId || item.read_at) return;
    setBusyId(item.id);
    setError("");
    try {
      const res = await markNotificationRead(item.id);
      setUnreadCount(res.unread_count);
      setItems((prev) =>
        filter === "unread"
          ? prev.filter((n) => n.id !== item.id)
          : prev.map((n) => (n.id === item.id ? res.notification : n))
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not mark notification as read.");
    } finally {
      setBusyId(null);
    }
  };

  const handleDelete = async (item: AppNotification) => {
    if (busyId) return;
    setBusyId(item.id);
    setError("");
    try {
      await deleteNotification(item.id);
      setItems((prev) => prev.filter((n) => n.id !== item.id));
      if (!item.read_at) {
        setUnreadCount((c) => Math.max(0, c - 1));
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not delete notification.");
    } finally {
      setBusyId(null);
    }
  };

  const handleMarkAllRead = async () => {
    if (bulkBusy || unreadCount === 0) return;
    setBulkBusy(true);
    setError("");
    try {
      await markAllNotificationsRead();
      setUnreadCount(0);
      setItems((prev) =>
        filter === "unread"
          ? []
          : prev.map((n) => ({ ...n, read_at: n.read_at ?? new Date().toISOString() }))
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not mark all notifications as read.");
    } finally {
      setBulkBusy(false);
    }
  };

  const handleClearRead = async () => {
    if (bulkBusy) return;
    setBulkBusy(true);
    setError("");
    try {
      const res = await clearReadNotifications();
      setUnreadCount(res.unread_count);
      setItems((prev) => prev.filter((n) => !n.read_at));
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not clear read notifications.");
    } finally {
      setBulkBusy(false);
    }
  };

  const hasReadItems = items.some((item) => item.read_at !== null);

  return (
    <div ref={containerRef} className="relative inline-block">
      <button
        type="button"
        className="icon-button relative"
        aria-label={unreadCount > 0 ? `Notifications (${unreadCount} unread)` : "Notifications"}
        aria-expanded={open}
        aria-haspopup="dialog"
        onClick={() => {
          setNotice("");
          setOpen((prev) => !prev);
        }}
      >
        <Bell aria-hidden="true" />
        {unreadCount > 0 && (
          <span
            className="absolute -top-1 -right-1 min-w-[18px] h-[18px] px-1 rounded-full bg-rose-600 text-white text-[10px] font-bold flex items-center justify-center leading-none shadow-sm"
            aria-hidden="true"
          >
            {unreadCount > 99 ? "99+" : unreadCount}
          </span>
        )}
      </button>

      {open && (
        <section
          className="fixed inset-x-3 top-16 sm:absolute sm:inset-x-auto sm:right-0 sm:top-full sm:mt-2 sm:w-96 max-h-[75vh] flex flex-col rounded-2xl border border-violet-200 bg-white shadow-xl z-50 overflow-hidden"
          aria-label="Notifications"
          role="dialog"
        >
          {/* Header */}
          <div className="flex items-center justify-between gap-2 px-4 py-3 border-b border-violet-100 bg-violet-50/40">
            <div className="flex items-center gap-2">
              <h2 className="m-0 text-sm font-bold text-slate-900">Notifications</h2>
              {unreadCount > 0 && (
                <span className="px-2 py-0.5 rounded-full bg-violet-100 text-violet-700 text-[11px] font-bold">
                  {unreadCount} new
                </span>
              )}
            </div>
            <button
              type="button"
              className="p-1 rounded-lg text-slate-500 hover:bg-violet-100 hover:text-slate-700 bg-transparent border-0 cursor-pointer"
              aria-label="Close notifications"
              onClick={() => setOpen(false)}
            >
              <X className="w-4 h-4" aria-hidden="true" />
            </button>
          </div>

          {/* Filter & Bulk Actions */}
          <div className="flex flex-wrap items-center justify-between gap-2 px-4 py-2 border-b border-slate-100 text-xs">
            <div className="flex items-center gap-1" role="tablist" aria-label="Notification filter">
              <button
                type="button"
                role="tab"
                aria-selected={filter === "all"}
                className={`px-2.5 py-1 rounded-lg font-semibold border-0 cursor-pointer ${
                  filter === "all" ? "bg-violet-600 text-white" : "bg-transparent text-slate-600 hover:bg-slate-100"
                }`}
                onClick={() => setFilter("all")}
              >
                All
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={filter === "unread"}
                className={`px-2.5 py-1 rounded-lg font-semibold border-0 cursor-pointer ${
                  filter === "unread" ? "bg-violet-600 text-white" : "bg-transparent text-slate-600 hover:bg-slate-100"
                }`}
                onClick={() => setFilter("unread")}
              >
                Unread
              </button>
            </div>
            <div className="flex items-center gap-2">
              {unreadCount > 0 && (
                <button
                  type="button"
                  disabled={bulkBusy}
                  onClick={() => void handleMarkAllRead()}
                  className="inline-flex items-center gap-1 text-violet-700 hover:text-violet-900 font-semibold bg-transparent border-0 cursor-pointer disabled:opacity-50"
                >
                  <CheckCheck className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>Mark all read</span>
                </button>
              )}
              {hasReadItems && (
                <button
                  type="button"
                  disabled={bulkBusy}
                  onClick={() => void handleClearRead()}
                  className="text-slate-500 hover:text-slate-700 font-medium bg-transparent border-0 cursor-pointer disabled:opacity-50"
                >
                  Clear read
                </button>
              )}
            </div>
          </div>

          {notice && (
            <p className="m-0 px-4 py-2 text-xs bg-amber-50 text-amber-800 border-b border-amber-100" role="status">
              {notice}
            </p>
          )}
          {error && (
            <p className="m-0 px-4 py-2 text-xs bg-rose-50 text-rose-700 border-b border-rose-100" role="alert">
              {error}
            </p>
          )}

          {/* Body */}
          <div className="overflow-y-auto flex-1 divide-y divide-slate-100">
            {loading ? (
              <div className="p-4 space-y-3" aria-label="Loading notifications">
                <div className="h-14 rounded-xl bg-violet-50 animate-pulse" />
                <div className="h-14 rounded-xl bg-violet-50 animate-pulse" />
              </div>
            ) : items.length === 0 ? (
              <div className="p-8 text-center">
                <Bell className="w-8 h-8 text-violet-300 mx-auto mb-2" aria-hidden="true" />
                <p className="m-0 text-sm font-semibold text-slate-700">
                  {filter === "unread" ? "No unread notifications" : "No notifications yet"}
                </p>
                <p className="m-0 mt-1 text-xs text-slate-500">
                  Classroom updates, quizzes, and account alerts will appear here.
                </p>
              </div>
            ) : (
              items.map((item) => {
                const isUnread = item.read_at === null;
                const { Icon, className } = notificationIcon(item.type);
                return (
                  <div
                    key={item.id}
                    className={`flex items-start gap-3 px-4 py-3 transition-colors ${
                      isUnread ? "bg-violet-50/50 hover:bg-violet-50" : "bg-white hover:bg-slate-50"
                    }`}
                  >
                    <div className={`w-9 h-9 rounded-xl flex items-center justify-center shrink-0 mt-0.5 ${className}`}>
                      <Icon className="w-4 h-4" aria-hidden="true" />
                    </div>
                    <button
                      type="button"
                      disabled={busyId === item.id}
                      onClick={() => void handleOpenItem(item)}
                      className="flex-1 min-w-0 text-left bg-transparent border-0 p-0 cursor-pointer"
                    >
                      <div className="flex items-center gap-1.5">
                        {isUnread && (
                          <span className="w-2 h-2 rounded-full bg-violet-600 shrink-0" aria-label="Unread" />
                        )}
                        <strong className="text-xs font-bold text-slate-900 truncate">{item.title}</strong>
                      </div>
                      <p className="m-0 mt-0.5 text-xs text-slate-600 leading-relaxed">{item.message}</p>
                      <div className="flex flex-wrap items-center gap-2 mt-1 text-[11px] text-slate-400">
                        {item.classroom_name && (
                          <span className="font-medium text-violet-700">{item.classroom_name}</span>
                        )}
                        <span>{formatRelativeTime(item.created_at)}</span>
                      </div>
                    </button>
                    <div className="flex flex-col gap-1 shrink-0">
                      {isUnread && (
                        <button
                          type="button"
                          disabled={busyId === item.id}
                          onClick={() => void handleMarkRead(item)}
                          title="Mark as read"
                          aria-label="Mark notification as read"
                          className="p-1 rounded-lg text-slate-400 hover:text-violet-700 hover:bg-violet-100 bg-transparent border-0 cursor-pointer"
                        >
                          <Check className="w-3.5 h-3.5" aria-hidden="true" />
                        </button>
                      )}
                      <button
                        type="button"
                        disabled={busyId === item.id}
                        onClick={() => void handleDelete(item)}
                        title="Delete notification"
                        aria-label="Delete notification"
                        className="p-1 rounded-lg text-slate-400 hover:text-rose-600 hover:bg-rose-50 bg-transparent border-0 cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                      </button>
                    </div>
                  </div>
                );
              })
            )}
          </div>
        </section>
      )}
    </div>
  );
}
