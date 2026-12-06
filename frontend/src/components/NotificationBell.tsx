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
import { toast } from "../services/toast";
import "../styles/notifications.css";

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
  const initializedCountRef = useRef(false);
  const previousCountRef = useRef(0);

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
      const next = res.unread_count;
      if (initializedCountRef.current && next > previousCountRef.current) {
        const diff = next - previousCountRef.current;
        toast.info(diff === 1 ? "You have a new notification." : `You have ${diff} new notifications.`);
      }
      initializedCountRef.current = true;
      previousCountRef.current = next;
      setUnreadCount(next);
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
        const reason = res.reason || "This resource is no longer available.";
        setNotice(reason);
        toast.warning(reason);
      }
    } catch (err) {
      const msg = err instanceof Error ? err.message : "Could not open notification.";
      setError(msg);
      toast.error(msg);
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
      previousCountRef.current = res.unread_count;
      setUnreadCount(res.unread_count);
      setItems((prev) =>
        filter === "unread"
          ? prev.filter((n) => n.id !== item.id)
          : prev.map((n) => (n.id === item.id ? res.notification : n))
      );
      toast.success("Notification marked as read.");
    } catch (err) {
      const msg = err instanceof Error ? err.message : "Could not mark notification as read.";
      setError(msg);
      toast.error(msg);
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
        setUnreadCount((c) => {
          const next = Math.max(0, c - 1);
          previousCountRef.current = next;
          return next;
        });
      }
      toast.success("Notification deleted.");
    } catch (err) {
      const msg = err instanceof Error ? err.message : "Could not delete notification.";
      setError(msg);
      toast.error(msg);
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
      previousCountRef.current = 0;
      setUnreadCount(0);
      setItems((prev) =>
        filter === "unread"
          ? []
          : prev.map((n) => ({ ...n, read_at: n.read_at ?? new Date().toISOString() }))
      );
      toast.success("All notifications marked as read.");
    } catch (err) {
      const msg = err instanceof Error ? err.message : "Could not mark all notifications as read.";
      setError(msg);
      toast.error(msg);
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
      previousCountRef.current = res.unread_count;
      setUnreadCount(res.unread_count);
      setItems((prev) => prev.filter((n) => !n.read_at));
      toast.success("Read notifications cleared.");
    } catch (err) {
      const msg = err instanceof Error ? err.message : "Could not clear read notifications.";
      setError(msg);
      toast.error(msg);
    } finally {
      setBulkBusy(false);
    }
  };

  const hasReadItems = items.some((item) => item.read_at !== null);

  return (
    <div ref={containerRef} className="lm-notif-root">
      <button
        type="button"
        className="lm-notif-bell"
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
          <span className="lm-notif-badge" aria-hidden="true">
            {unreadCount > 99 ? "99+" : unreadCount}
          </span>
        )}
      </button>

      {open && (
        <>
          <div className="lm-notif-backdrop" aria-hidden="true" onClick={() => setOpen(false)} />
          <section className="lm-notif-panel" aria-label="Notifications" role="dialog">
            <div className="lm-notif-header">
              <div className="lm-notif-header-title">
                <h2>Notifications</h2>
                {unreadCount > 0 && <span className="lm-notif-pill">{unreadCount} new</span>}
              </div>
              <button
                type="button"
                className="lm-notif-close"
                aria-label="Close notifications"
                onClick={() => setOpen(false)}
              >
                <X aria-hidden="true" />
              </button>
            </div>

            <div className="lm-notif-toolbar">
              <div className="lm-notif-tabs" role="tablist" aria-label="Notification filter">
                <button
                  type="button"
                  role="tab"
                  aria-selected={filter === "all"}
                  className={`lm-notif-tab${filter === "all" ? " is-active" : ""}`}
                  onClick={() => setFilter("all")}
                >
                  All
                </button>
                <button
                  type="button"
                  role="tab"
                  aria-selected={filter === "unread"}
                  className={`lm-notif-tab${filter === "unread" ? " is-active" : ""}`}
                  onClick={() => setFilter("unread")}
                >
                  Unread
                </button>
              </div>
              <div className="lm-notif-bulk">
                {unreadCount > 0 && (
                  <button
                    type="button"
                    disabled={bulkBusy}
                    onClick={() => void handleMarkAllRead()}
                    className="lm-notif-bulk-btn"
                  >
                    <CheckCheck className="w-4 h-4" aria-hidden="true" />
                    <span>Mark all read</span>
                  </button>
                )}
                {hasReadItems && (
                  <button
                    type="button"
                    disabled={bulkBusy}
                    onClick={() => void handleClearRead()}
                    className="lm-notif-bulk-btn muted"
                  >
                    Clear read
                  </button>
                )}
              </div>
            </div>

            {notice && (
              <p className="lm-notif-alert warn" role="status">
                {notice}
              </p>
            )}
            {error && (
              <p className="lm-notif-alert error" role="alert">
                {error}
              </p>
            )}

            <div className="lm-notif-list">
              {loading ? (
                <div className="p-4 space-y-3" aria-label="Loading notifications">
                  <div className="h-16 rounded-xl bg-violet-50 animate-pulse" />
                  <div className="h-16 rounded-xl bg-violet-50 animate-pulse" />
                </div>
              ) : items.length === 0 ? (
                <div className="lm-notif-empty">
                  <Bell aria-hidden="true" />
                  <strong>{filter === "unread" ? "No unread notifications" : "No notifications yet"}</strong>
                  <p>Classroom updates, quizzes, and account alerts will appear here.</p>
                </div>
              ) : (
                items.map((item) => {
                  const isUnread = item.read_at === null;
                  const { Icon, className } = notificationIcon(item.type);
                  return (
                    <article
                      key={item.id}
                      className={`lm-notif-item${isUnread ? " is-unread" : ""}`}
                    >
                      <div className={`lm-notif-icon ${className}`}>
                        <Icon aria-hidden="true" />
                      </div>
                      <button
                        type="button"
                        disabled={busyId === item.id}
                        onClick={() => void handleOpenItem(item)}
                        className="lm-notif-body-btn"
                      >
                        <div className="lm-notif-title-row">
                          {isUnread && <span className="lm-notif-dot" aria-label="Unread" />}
                          <span className="lm-notif-title">{item.title}</span>
                        </div>
                        <p className="lm-notif-message">{item.message}</p>
                        <div className="lm-notif-meta">
                          {item.classroom_name && (
                            <span className="lm-notif-classroom">Classroom: {item.classroom_name}</span>
                          )}
                          <span className="lm-notif-time">{formatRelativeTime(item.created_at)}</span>
                        </div>
                      </button>
                      <div className="lm-notif-actions">
                        {isUnread && (
                          <button
                            type="button"
                            disabled={busyId === item.id}
                            onClick={() => void handleMarkRead(item)}
                            title="Mark as read"
                            aria-label="Mark notification as read"
                            className="lm-notif-action-btn"
                          >
                            <Check aria-hidden="true" />
                          </button>
                        )}
                        <button
                          type="button"
                          disabled={busyId === item.id}
                          onClick={() => void handleDelete(item)}
                          title="Delete notification"
                          aria-label="Delete notification"
                          className="lm-notif-action-btn danger"
                        >
                          <Trash2 aria-hidden="true" />
                        </button>
                      </div>
                    </article>
                  );
                })
              )}
            </div>
          </section>
        </>
      )}
    </div>
  );
}
