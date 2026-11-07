import type { DailyTaskId } from "../types/workspace";

interface TaskDefinition { id: DailyTaskId; title: string; target: number; coins: number; to: string; }
export const dailyTaskDefinitions: readonly TaskDefinition[] = [
  { id: "add-material", title: "Upload a document", target: 1, coins: 10, to: "/documents?upload=1" },
  { id: "create-card", title: "Create a flashcard", target: 1, coins: 10, to: "/flashcards" },
  { id: "review-cards", title: "Review 3 cards", target: 3, coins: 20, to: "/flashcards" },
  { id: "complete-quiz", title: "Complete a quiz", target: 1, coins: 20, to: "/quizzes" },
];
