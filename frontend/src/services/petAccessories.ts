import { request } from "./api";
import type {
  AccessoryCategory,
  EquippedAccessoryMap,
  PetAccessoriesData,
  PetAccessoryMutationResponse,
} from "../types/accessories";

export const getPetAccessories = () =>
  request<{ data: PetAccessoriesData }>("/api/pet/accessories");

export const purchasePetAccessory = (accessoryId: string) =>
  request<PetAccessoryMutationResponse>("/api/pet/accessories/purchase", {
    method: "POST",
    body: JSON.stringify({ accessory_id: accessoryId }),
  });

export const equipPetAccessory = (accessoryId: string) =>
  request<PetAccessoryMutationResponse>("/api/pet/accessories/equip", {
    method: "POST",
    body: JSON.stringify({ accessory_id: accessoryId }),
  });

export const unequipPetAccessory = (payload: { category?: AccessoryCategory; accessory_id?: string }) =>
  request<PetAccessoryMutationResponse>("/api/pet/accessories/unequip", {
    method: "POST",
    body: JSON.stringify(payload),
  });

export const syncEquippedAccessories = (equipped: EquippedAccessoryMap) =>
  request<PetAccessoryMutationResponse>("/api/pet/accessories/equipped", {
    method: "PUT",
    body: JSON.stringify({ equipped }),
  });
