import { request } from "./api";
import type { RewardData } from "../types/rewards";
export const getRewards = () => request<{ data: RewardData }>("/api/rewards");
export const claimReward = (task: string) => request<{ data: RewardData }>("/api/rewards/claim", { method: "POST", body: JSON.stringify({ task }) });
export const equipCosmetic = (item: string) => request<{ data: RewardData }>("/api/pet/cosmetics", { method: "POST", body: JSON.stringify({ item }) });
