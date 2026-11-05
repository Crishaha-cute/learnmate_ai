import type { DailyTaskId, Workspace } from "../types/workspace";
import { localDateKey } from "./workspace";

interface TaskDefinition { id: DailyTaskId; title: string; target: number; coins: number; to: string; }
export const dailyTaskDefinitions: readonly TaskDefinition[] = [
  { id: "add-material", title: "Upload a document", target: 1, coins: 10, to: "/quizzes" },
  { id: "create-card", title: "Create a flashcard", target: 1, coins: 10, to: "/flashcards" },
  { id: "review-cards", title: "Review 3 different flashcards", target: 3, coins: 20, to: "/flashcards" },
  { id: "feed-pet", title: "Feed your study companion", target: 1, coins: 5, to: "/pets" },
];

export function getDailyTasks(workspace: Workspace, now = new Date()) {
  const day = localDateKey(now);
  const isToday = (date?: string | null) => Boolean(date && localDateKey(new Date(date)) === day);
  const reviews = workspace.sessions.filter(session => isToday(session.completedAt));
  const progress: Record<DailyTaskId, number> = {
    "add-material": workspace.materials.filter(material => isToday(material.createdAt)).length,
    "review-material": new Set(reviews.filter(session => !session.sourceId.startsWith("card:")).map(session => session.sourceId)).size,
    "create-card": workspace.cards.filter(card => isToday(card.createdAt)).length,
    "review-cards": new Set(reviews.filter(session => session.sourceId.startsWith("card:")).map(session => session.sourceId)).size,
    "feed-pet": isToday(workspace.petCare.fedAt) ? 1 : 0,
  };
  return dailyTaskDefinitions.map(task => {
    const claimed = workspace.taskClaims.some(claim => claim.day === day && claim.taskId === task.id);
    const count = Math.min(task.target, progress[task.id]);
    return { ...task, progress: claimed ? task.target : count, completed: claimed || count >= task.target, claimed };
  });
}

/** Local prototype only. Production must validate tasks and award coins server-side. */
export function claimTaskReward(workspace: Workspace, taskId: DailyTaskId, now = new Date()): Workspace {
  const task = getDailyTasks(workspace, now).find(item => item.id === taskId);
  if (!task?.completed || task.claimed) return workspace;
  return { ...workspace, taskClaims: [...workspace.taskClaims, { taskId, day: localDateKey(now), coins: task.coins, claimedAt: now.toISOString() }] };
}

export function getCoinBalance(workspace: Workspace): number {
  return workspace.taskClaims.reduce((sum, claim) => sum + claim.coins, 0);
}
