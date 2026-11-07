export interface RewardTask { id: string; title: string; coins: number; target: number; to: string; progress: number; completed: boolean; claimed: boolean }
export interface Cosmetic { id: string; name: string; type: "theme" | "accessory"; cost: number; owned: boolean }
export interface RewardData { coins: number; total_xp: number; day: string; timezone: string; tasks: RewardTask[]; cosmetics: Cosmetic[] }
