import type { AccessoryCategory, EquippedAccessoryLayer } from "../types/accessories";
import type { PetSpecies } from "../types/domain";
import "./PetAccessoryLayers.css";

interface SlotPlacement {
  top: string;
  left: string;
  width: string;
  rotate?: string;
  offsetY?: string;
}

const DEFAULT_PLACEMENTS: Record<AccessoryCategory, SlotPlacement> = {
  back: { top: "58%", left: "46%", width: "72%", offsetY: "-50%" },
  neck: { top: "65%", left: "51%", width: "26%", offsetY: "-44%" },
  face: { top: "50%", left: "55%", width: "30%", offsetY: "-50%" },
  hair: { top: "36%", left: "62%", width: "17%", rotate: "14deg", offsetY: "-50%" },
  headwear: { top: "35%", left: "51%", width: "31%", offsetY: "-60%" },
  effect: { top: "54%", left: "51%", width: "84%", offsetY: "-50%" },
};

const SPECIES_OVERRIDES: Record<PetSpecies, Partial<Record<AccessoryCategory, Partial<SlotPlacement>>>> = {
  cat: {
    headwear: { top: "35%", left: "50%", width: "30%" },
    hair: { top: "35%", left: "61%", width: "16%", rotate: "14deg" },
    face: { top: "51%", left: "57%", width: "33%" },
    neck: { top: "66%", left: "51%", width: "26%" },
    back: { top: "58%", left: "46%", width: "72%" },
  },
  dog: {
    headwear: { top: "35%", left: "51%", width: "32%" },
    hair: { top: "37%", left: "63%", width: "17%", rotate: "14deg" },
    face: { top: "48%", left: "54%", width: "34%" },
    neck: { top: "63%", left: "50%", width: "26%" },
    back: { top: "57%", left: "45%", width: "72%" },
  },
  dragon: {
    headwear: { top: "37%", left: "54%", width: "30%" },
    hair: { top: "40%", left: "64%", width: "16%", rotate: "12deg" },
    face: { top: "50%", left: "57%", width: "33%" },
    neck: { top: "63%", left: "52%", width: "26%" },
    back: { top: "56%", left: "47%", width: "70%" },
  },
  fox: {
    headwear: { top: "36%", left: "52%", width: "30%" },
    hair: { top: "37%", left: "63%", width: "16%", rotate: "14deg" },
    face: { top: "50%", left: "58%", width: "33%" },
    neck: { top: "64%", left: "51%", width: "26%" },
    back: { top: "57%", left: "46%", width: "72%" },
  },
  owl: {
    headwear: { top: "50%", left: "50%", width: "28%" },
    hair: { top: "51%", left: "61%", width: "15%", rotate: "12deg" },
    face: { top: "60%", left: "52%", width: "31%" },
    neck: { top: "70%", left: "52%", width: "26%" },
    back: { top: "64%", left: "50%", width: "72%" },
    effect: { top: "64%", left: "51%", width: "76%" },
  },
  rabbit: {
    headwear: { top: "49%", left: "55%", width: "27%" },
    hair: { top: "48%", left: "62%", width: "15%", rotate: "14deg" },
    face: { top: "59%", left: "58%", width: "30%" },
    neck: { top: "69%", left: "54%", width: "24%" },
    back: { top: "62%", left: "49%", width: "68%" },
  },
};

function getPlacement(species: PetSpecies, category: AccessoryCategory): SlotPlacement {
  return {
    ...DEFAULT_PLACEMENTS[category],
    ...(SPECIES_OVERRIDES[species]?.[category] ?? {}),
  };
}

function layerZIndex(category: AccessoryCategory): number {
  switch (category) {
    case "back":
      return 1;
    case "neck":
      return 3;
    case "face":
      return 4;
    case "hair":
      return 5;
    case "headwear":
      return 6;
    case "effect":
      return 7;
  }
}

export function PetAccessoryLayers({
  species,
  accessories,
  layerFilter,
}: {
  species: PetSpecies;
  accessories: EquippedAccessoryLayer[];
  layerFilter?: "behind" | "front";
}) {
  const filtered = accessories.filter((item) => {
    if (layerFilter === "behind") return item.category === "back";
    if (layerFilter === "front") return item.category !== "back";
    return true;
  });

  if (filtered.length === 0) return null;

  return (
    <>
      {filtered.map((item) => {
        const placement = getPlacement(species, item.category);
        return (
          <img
            key={`${item.category}-${item.id}`}
            src={item.image_url}
            alt={item.name}
            draggable={false}
            decoding="async"
            className={`pet-acc-layer pet-acc-cat-${item.category} pet-acc-rarity-${item.rarity.toLowerCase()}`}
            style={{
              top: placement.top,
              left: placement.left,
              width: placement.width,
              zIndex: layerZIndex(item.category),
              transform: `translate(-50%, ${placement.offsetY ?? "-50%"}) rotate(${placement.rotate ?? "0deg"})`,
            }}
          />
        );
      })}
    </>
  );
}
