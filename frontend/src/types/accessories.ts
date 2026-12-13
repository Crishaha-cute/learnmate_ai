export type AccessoryCategory = "headwear" | "hair" | "face" | "neck" | "back" | "effect";

export type AccessoryRarity = "Common" | "Rare" | "Epic" | "Legendary";

export interface AccessoryCategoryMeta {
  id: AccessoryCategory;
  label: string;
  description: string;
  layer_order: number;
}

export interface PetAccessory {
  id: string;
  name: string;
  description: string;
  category: AccessoryCategory;
  image_url: string;
  price: number;
  rarity: AccessoryRarity;
  layer_order: number;
  owned: boolean;
  equipped: boolean;
  purchased_at: string | null;
}

export interface EquippedAccessoryLayer {
  id: string;
  name: string;
  category: AccessoryCategory;
  image_url: string;
  rarity: AccessoryRarity;
  layer_order: number;
}

export type EquippedAccessoryMap = Record<AccessoryCategory, string | null>;

export interface PetAccessoriesData {
  coins: number;
  categories: AccessoryCategoryMeta[];
  accessories: PetAccessory[];
  equipped: EquippedAccessoryMap;
  equipped_items: EquippedAccessoryLayer[];
  pet: {
    id: number;
    species: string;
    name: string;
    level: number;
    xp: number;
    theme: string;
  } | null;
}

export interface PetAccessoryMutationResponse {
  message: string;
  data: PetAccessoriesData;
}
