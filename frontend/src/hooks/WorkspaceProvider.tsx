import { useCallback, useEffect, useRef, useState, type ReactNode } from "react";
import { WorkspaceContext } from "./WorkspaceContext";
import { emptyWorkspace, loadWorkspace, workspaceKey, localDateKey } from "../services/workspace";
import type { DailyTaskId, Workspace } from "../types/workspace";
import { getRewards, claimReward } from "../services/rewards";
import type { RewardData } from "../types/rewards";
import { useLocalDay } from "./useLocalDay";
import { listMaterials, materialMetadata } from "../services/library";
import { beginStudySession, completeStudySession, ensureFlashcard, getActivityCalendar, listFlashcards, listStudyReviews, revealStudySession } from "../services/progress";
import type { ActivityCalendarData, LearningSession } from "../types/progress";

export function WorkspaceProvider({ email, children }: { email: string; children: ReactNode }) {
  const day = useLocalDay();
  const [loaded] = useState(() => {
    try { return { workspace: loadWorkspace(email), error: "" }; }
    catch (error) { return { workspace: emptyWorkspace(), error: error instanceof Error ? error.message : "Could not load study data." }; }
  });
  const [workspace, setWorkspace] = useState(loaded.workspace);
  const [error, setError] = useState(loaded.error);
  const current = useRef(workspace);
  const [libraryLoading, setLibraryLoading] = useState(true);
  const [libraryError, setLibraryError] = useState("");
  const generation = useRef(0);
  const [calendar, setCalendar] = useState<ActivityCalendarData | null>(null);
  const [calendarLoading, setCalendarLoading] = useState(true);
  const [calendarError, setCalendarError] = useState("");
  const [studyLoading, setStudyLoading] = useState(true);
  const [studyError, setStudyError] = useState("");
  const calendarRequest = useRef<AbortController | null>(null);
  const studyGeneration = useRef(0);
  const studyMutation = useRef(0);
  const studySessions = useRef(new Map<string, LearningSession>());
  const [rewards, setRewards] = useState<RewardData | null>(null);
  const [rewardsError, setRewardsError] = useState("");
  const rewardSequence = useRef(0);
  const reminderSentDay = useRef("");
  const refreshRewards = useCallback(async () => {
    const sequence = ++rewardSequence.current;
    try { const response = await getRewards(); if (sequence === rewardSequence.current) { setRewards(response.data); setRewardsError(""); } }
    catch (err) { if (sequence === rewardSequence.current) setRewardsError(err instanceof Error ? err.message : "Could not load rewards."); }
  }, []);
  useEffect(() => {
    const timer = window.setTimeout(() => void refreshRewards(), 0);
    const changed = () => void refreshRewards();
    const visible = () => { if (document.visibilityState === "visible") changed(); };
    window.addEventListener("learnmate:activity-updated", changed); document.addEventListener("visibilitychange", visible);
    const sequence = rewardSequence;
    return () => { window.clearTimeout(timer); sequence.current++; window.removeEventListener("learnmate:activity-updated", changed); document.removeEventListener("visibilitychange", visible); };
  }, [refreshRewards, day]);
  useEffect(() => {
    if (!workspace.reminders || !rewards || !("Notification" in window) || Notification.permission !== "granted") return;

    let timer: number;
    let active = true;
    const scheduleReminder = () => {
      const now = new Date();
      const reminderAt = new Date(now);
      reminderAt.setHours(19, 0, 0, 0);
      if (reminderAt <= now) reminderAt.setDate(reminderAt.getDate() + 1);

      timer = window.setTimeout(() => {
        if (!active) return;
        const today = localDateKey();
        const remainingTasks = rewards.tasks.filter(task => !task.completed).length;
        if (remainingTasks > 0 && reminderSentDay.current !== today) {
          reminderSentDay.current = today;
          const notification = new Notification("Daily study reminder", {
            body: `You have ${remainingTasks} daily task${remainingTasks === 1 ? "" : "s"} left. Open LearnMate to keep your study streak going.`,
            icon: "/favicon.svg",
          });
          notification.onclick = () => window.focus();
        }
        scheduleReminder();
      }, reminderAt.getTime() - now.getTime());
    };

    scheduleReminder();
    return () => {
      active = false;
      window.clearTimeout(timer);
    };
  }, [rewards, workspace.reminders]);
  const refreshCalendar = useCallback(async () => {
    calendarRequest.current?.abort();
    const controller = new AbortController();
    calendarRequest.current = controller;
    setCalendarLoading(true);
    try {
      const response = await getActivityCalendar(controller.signal);
      if (!controller.signal.aborted) { setCalendar(response.data); setCalendarError(""); }
    } catch (err) {
      if (!controller.signal.aborted) setCalendarError(err instanceof Error ? err.message : "Could not load activity.");
    } finally { if (!controller.signal.aborted) setCalendarLoading(false); }
  }, []);
  const refreshStudyData = useCallback(async () => {
    const version = ++studyGeneration.current;
    const mutationAtStart = studyMutation.current;
    setStudyLoading(true);
    try {
      const [cards, reviews] = await Promise.all([listFlashcards(), listStudyReviews()]);
      if (version !== studyGeneration.current || mutationAtStart !== studyMutation.current) return;
      const cardsById = new Map(cards.data.map(card => [card.id, card]));
      // Preserve unsynced device cards and legacy reviews without uploading past completions.
      for (const card of current.current.cards) if (!card.synced && !cardsById.has(card.id)) cardsById.set(card.id, card);
      const sessions = new Map(reviews.data.map(session => [`${session.sourceId}:${localDateKey(new Date(session.completedAt))}`, session]));
      for (const session of current.current.sessions) {
        const key = `${session.sourceId}:${localDateKey(new Date(session.completedAt))}`;
        if (!sessions.has(key)) sessions.set(key, session);
      }
      current.current = { ...current.current, cards: [...cardsById.values()], sessions: [...sessions.values()].sort((a, b) => b.completedAt.localeCompare(a.completedAt)) };
      setWorkspace(current.current); setStudyError("");
    } catch (err) {
      if (version === studyGeneration.current) setStudyError(err instanceof Error ? err.message : "Could not load saved study data.");
    } finally { if (version === studyGeneration.current) setStudyLoading(false); }
  }, []);
  const refreshMaterials = useCallback(async () => {
    const version = ++generation.current;
    setLibraryLoading(true);
    try {
      const first = await listMaterials({ per_page: 100 });
      const materials = [...first.data];
      // Metadata only. Document text is fetched on demand and never persisted in browser storage.
      for (let page = 2; page <= first.meta.last_page; page++) materials.push(...(await listMaterials({ per_page: 100, page })).data);
      if (version !== generation.current) return;
      current.current = { ...current.current, materials: materials.map(materialMetadata) };
      setWorkspace(current.current); setLibraryError("");
    } catch (err) {
      if (version === generation.current) setLibraryError(err instanceof Error ? err.message : "Could not load your library.");
    } finally { if (version === generation.current) setLibraryLoading(false); }
  }, []);
  useEffect(() => {
    const timer = window.setTimeout(() => void refreshMaterials(), 0);
    const sequence = generation;
    const visible = () => { if (document.visibilityState === "visible") void refreshMaterials(); };
    document.addEventListener("visibilitychange", visible);
    return () => { window.clearTimeout(timer); sequence.current++; document.removeEventListener("visibilitychange", visible); };
  }, [refreshMaterials]);
  useEffect(() => {
    let timer = window.setTimeout(() => { void refreshCalendar(); void refreshStudyData(); }, 0);
    const studySequence = studyGeneration;
    const changed = () => { window.clearTimeout(timer); timer = window.setTimeout(() => void refreshCalendar(), 100); };
    const visible = () => { if (document.visibilityState === "visible") { changed(); void refreshStudyData(); } };
    window.addEventListener("learnmate:activity-updated", changed);
    document.addEventListener("visibilitychange", visible);
    return () => { window.clearTimeout(timer); calendarRequest.current?.abort(); studySequence.current++; window.removeEventListener("learnmate:activity-updated", changed); document.removeEventListener("visibilitychange", visible); };
  }, [refreshCalendar, refreshStudyData]);
  const update = useCallback((change: (value: Workspace) => Workspace): boolean => {
    if (loaded.error) return false;
    try {
      const next = change(current.current);
      localStorage.setItem(workspaceKey(email), JSON.stringify({ ...next, materials: [] }));
      if (next.cards !== current.current.cards || next.sessions !== current.current.sessions) studyMutation.current++;
      current.current = { ...next, materials: current.current.materials };
      setWorkspace(current.current);
      setError("");
      return true;
    } catch { setError("Your changes could not be saved. Check available browser storage and try again."); return false; }
  }, [email, loaded.error]);
  const startStudy = useCallback(async (sourceId: string) => {
    const isCard = sourceId.startsWith("card:");
    const id = sourceId.replace(/^(card|material):/, "");
    if (isCard) {
      const card = current.current.cards.find(item => item.id === id);
      if (!card) throw new Error("This flashcard is no longer available.");
      const saved = await ensureFlashcard(card);
      update(value => ({ ...value, cards: value.cards.map(item => item.id === saved.id ? saved : item) }));
    }
    const session = await beginStudySession(isCard ? "flashcard" : "study_material", id);
    studySessions.current.set(sourceId, session);
    return session;
  }, [update]);
  const revealStudy = useCallback(async (sourceId: string) => {
    try {
      const session = await startStudy(sourceId);
      studySessions.current.set(sourceId, await revealStudySession(session.id));
      setError(""); return true;
    } catch (err) { setError(err instanceof Error ? err.message : "Could not start this review."); return false; }
  }, [startStudy]);
  const completeStudy = useCallback(async (sourceId: string, title: string) => {
    try {
      const session = studySessions.current.get(sourceId) ?? await startStudy(sourceId);
      const completed = await completeStudySession(session.id);
      studySessions.current.set(sourceId, completed);
      if (!completed.completed_at) throw new Error("This review has not completed.");
      update(value => ({ ...value, sessions: [{ id: completed.id, sourceId, title: completed.title || title, completedAt: completed.completed_at! }, ...value.sessions.filter(item => item.id !== completed.id && !(item.sourceId === sourceId && localDateKey(new Date(item.completedAt)) === localDateKey(new Date(completed.completed_at!))))] }));
      return true;
    } catch (err) { setError(err instanceof Error ? err.message : "Could not save this review."); return false; }
  }, [startStudy, update]);
  const claimTask = async (taskId: DailyTaskId | string) => {
    try { const response = await claimReward(taskId); setRewards(response.data); setRewardsError(""); return true; }
    catch (err) { setRewardsError(err instanceof Error ? err.message : "Could not claim reward."); return false; }
  };
  return <WorkspaceContext.Provider value={{ workspace, error, update, startStudy, revealStudy, completeStudy, claimTask, rewards, rewardsError, refreshRewards, day, libraryLoading, libraryError, refreshMaterials, calendar, calendarLoading, calendarError, refreshCalendar, studyLoading, studyError, refreshStudyData }}>{children}</WorkspaceContext.Provider>;
}
