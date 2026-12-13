import { useCallback, useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import {
  ArrowLeft,
  Backpack,
  Check,
  Coins,
  Crown,
  Eye,
  Glasses,
  Heart,
  Package,
  RotateCcw,
  Save,
  Shirt,
  ShoppingBag,
  Sparkles,
  Store,
  Wand2,
  X,
} from "lucide-react";
import { AnimatedPet } from "../components/AnimatedPet";
import { getPet } from "../data/pets";
import { useDemo } from "../hooks/useDemo";
import { useWorkspace } from "../hooks/useWorkspace";
import { aiError } from "../services/ai";
import {
  equipPetAccessory,
  getPetAccessories,
  purchasePetAccessory,
  syncEquippedAccessories,
  unequipPetAccessory,
} from "../services/petAccessories";
import { toast } from "../services/toast";
import type {
  AccessoryCategory,
  AccessoryRarity,
  EquippedAccessoryLayer,
  EquippedAccessoryMap,
  PetAccessoriesData,
  PetAccessory,
} from "../types/accessories";
import "../styles/pet-shop.css";

const EMPTY_EQUIPPED: EquippedAccessoryMap = {
  headwear: null,
  hair: null,
  face: null,
  neck: null,
  back: null,
  effect: null,
};

const CATEGORY_ICONS: Record<AccessoryCategory, typeof Crown> = {
  headwear: Crown,
  hair: Heart,
  face: Glasses,
  neck: Shirt,
  back: Backpack,
  effect: Sparkles,
};

const RARITIES: Array<"all" | AccessoryRarity> = ["all", "Common", "Rare", "Epic", "Legendary"];

export function PetShopPage() {
  const { profile, pet, refreshPet } = useDemo();
  const { refreshRewards } = useWorkspace();

  const [data, setData] = useState<PetAccessoriesData | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState("");
  const [busyId, setBusyId] = useState<string | null>(null);
  const [savingOutfit, setSavingOutfit] = useState(false);

  const [viewMode, setViewMode] = useState<"shop" | "inventory">("shop");
  const [category, setCategory] = useState<"all" | AccessoryCategory>("all");
  const [rarity, setRarity] = useState<"all" | AccessoryRarity>("all");
  const [previewMap, setPreviewMap] = useState<EquippedAccessoryMap>(EMPTY_EQUIPPED);
  const [feedback, setFeedback] = useState<{ type: "success" | "error"; text: string } | null>(null);

  const loadShop = useCallback(async () => {
    setLoading(true);
    setLoadError("");
    try {
      const res = await getPetAccessories();
      setData(res.data);
      setPreviewMap(res.data.equipped);
      setLoadError("");
    } catch (err) {
      setLoadError(aiError(err));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    let active = true;
    void getPetAccessories()
      .then((res) => {
        if (!active) return;
        setData(res.data);
        setPreviewMap(res.data.equipped);
        setLoadError("");
      })
      .catch((err: unknown) => {
        if (active) setLoadError(aiError(err));
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    if (!feedback) return;
    const timer = setTimeout(() => setFeedback(null), 4500);
    return () => clearTimeout(timer);
  }, [feedback]);

  const accessoryById = useMemo(() => {
    const map = new Map<string, PetAccessory>();
    for (const item of data?.accessories ?? []) {
      map.set(item.id, item);
    }
    return map;
  }, [data]);

  const previewLayers: EquippedAccessoryLayer[] = useMemo(() => {
    const layers: EquippedAccessoryLayer[] = [];
    for (const cat of Object.keys(previewMap) as AccessoryCategory[]) {
      const id = previewMap[cat];
      if (!id) continue;
      const item = accessoryById.get(id);
      if (item) {
        layers.push({
          id: item.id,
          name: item.name,
          category: item.category,
          image_url: item.image_url,
          rarity: item.rarity,
          layer_order: item.layer_order,
        });
      }
    }
    return layers.sort((a, b) => a.layer_order - b.layer_order);
  }, [previewMap, accessoryById]);

  const hasUnsavedChanges = useMemo(() => {
    if (!data) return false;
    return (Object.keys(EMPTY_EQUIPPED) as AccessoryCategory[]).some(
      (cat) => previewMap[cat] !== data.equipped[cat],
    );
  }, [data, previewMap]);

  const unownedPreviewItems = useMemo(() => {
    return previewLayers
      .map((layer) => accessoryById.get(layer.id))
      .filter((item): item is PetAccessory => Boolean(item && !item.owned));
  }, [previewLayers, accessoryById]);

  const canSaveCombination = hasUnsavedChanges && unownedPreviewItems.length === 0;

  const filteredAccessories = useMemo(() => {
    const list = data?.accessories ?? [];
    return list.filter((item) => {
      if (viewMode === "inventory" && !item.owned) return false;
      if (category !== "all" && item.category !== category) return false;
      if (rarity !== "all" && item.rarity !== rarity) return false;
      return true;
    });
  }, [data, viewMode, category, rarity]);

  const ownedCount = useMemo(
    () => (data?.accessories ?? []).filter((item) => item.owned).length,
    [data],
  );

  const syncAfterMutation = async (nextData: PetAccessoriesData, msg: string) => {
    setData(nextData);
    setPreviewMap(nextData.equipped);
    setFeedback({ type: "success", text: msg });
    toast.success(msg);
    await Promise.all([refreshPet(true), refreshRewards()]);
  };

  const handleBuy = async (item: PetAccessory) => {
    if (busyId || savingOutfit) return;
    if ((data?.coins ?? 0) < item.price) {
      const needed = item.price - (data?.coins ?? 0);
      const msg = `You need ${needed} more coin${needed === 1 ? "" : "s"} to unlock ${item.name}. Complete quizzes, flashcards, or daily tasks to earn more!`;
      setFeedback({ type: "error", text: msg });
      toast.error(msg);
      return;
    }

    setBusyId(item.id);
    setFeedback(null);
    try {
      const res = await purchasePetAccessory(item.id);
      setData(res.data);
      // Keep the newly purchased item in preview so user can equip or save right away
      setPreviewMap((prev) => ({ ...prev, [item.category]: item.id }));
      setFeedback({ type: "success", text: res.message });
      toast.success(res.message);
      await refreshRewards();
    } catch (err) {
      const msg = aiError(err);
      setFeedback({ type: "error", text: msg });
      toast.error(msg);
    } finally {
      setBusyId(null);
    }
  };

  const handleEquip = async (item: PetAccessory) => {
    if (busyId || savingOutfit) return;
    setBusyId(item.id);
    setFeedback(null);
    try {
      const res = await equipPetAccessory(item.id);
      await syncAfterMutation(res.data, res.message);
    } catch (err) {
      const msg = aiError(err);
      setFeedback({ type: "error", text: msg });
      toast.error(msg);
    } finally {
      setBusyId(null);
    }
  };

  const handleUnequip = async (cat: AccessoryCategory, itemId?: string) => {
    if (busyId || savingOutfit) return;
    setBusyId(itemId ?? cat);
    setFeedback(null);
    try {
      const res = await unequipPetAccessory({ category: cat });
      await syncAfterMutation(res.data, res.message);
    } catch (err) {
      const msg = aiError(err);
      setFeedback({ type: "error", text: msg });
      toast.error(msg);
    } finally {
      setBusyId(null);
    }
  };

  const handleSaveOutfit = async () => {
    if (!canSaveCombination || savingOutfit || busyId) return;
    setSavingOutfit(true);
    setFeedback(null);
    try {
      const res = await syncEquippedAccessories(previewMap);
      await syncAfterMutation(res.data, res.message);
    } catch (err) {
      const msg = aiError(err);
      setFeedback({ type: "error", text: msg });
      toast.error(msg);
    } finally {
      setSavingOutfit(false);
    }
  };

  const togglePreview = (item: PetAccessory) => {
    setPreviewMap((prev) => ({
      ...prev,
      [item.category]: prev[item.category] === item.id ? null : item.id,
    }));
  };

  const resetPreview = () => {
    if (!data) return;
    setPreviewMap(data.equipped);
  };

  const speciesInfo = getPet(profile.petSpecies);

  return (
    <div className="page pet-shop-page">
      {/* ── Header ── */}
      <div className="pet-shop-header">
        <div className="pet-shop-title-group">
          <Link className="secondary-button compact pet-shop-back" to="/pets" aria-label="Back to My Pet">
            <ArrowLeft aria-hidden="true" />
            <span>My Pet</span>
          </Link>
          <div>
            <h1>Pet Studio</h1>
          </div>
        </div>

        <div className="pet-shop-coins-bar">
          <div className="shop-coin-pill" aria-label="Available coins">
            <Coins aria-hidden="true" />
            <strong>{data ? data.coins.toLocaleString() : "—"}</strong>
            <span>coins</span>
          </div>
          <Link className="secondary-button compact" to="/dashboard#daily-tasks">
            Earn Coins
          </Link>
        </div>
      </div>

      {feedback && (
        <div className={`shop-feedback shop-feedback-${feedback.type}`} role="status" aria-live="polite">
          <span>{feedback.text}</span>
          <button type="button" onClick={() => setFeedback(null)} aria-label="Dismiss message">
            <X size={16} />
          </button>
        </div>
      )}

      {loading ? (
        <div className="shop-loading-card">
          <Sparkles className="spin-soft" aria-hidden="true" />
          <p>Opening the Pet Accessory Studio…</p>
        </div>
      ) : loadError ? (
        <div className="shop-error-card" role="alert">
          <p>{loadError}</p>
          <button type="button" className="primary-button" onClick={() => void loadShop()}>
            Retry
          </button>
        </div>
      ) : (
        <div className="pet-shop-layout">
          {/* ══════════ LEFT: LIVE PET PREVIEW STAGE ══════════ */}
          <aside className="shop-stage-column">
            <div className={`shop-preview-stage pet-theme-${pet?.theme ?? "lavender"}`}>
              <div className="stage-top-bar">
                <span className="stage-pet-badge">
                  {speciesInfo.label} · Lv. {profile.level}
                </span>
                {hasUnsavedChanges && (
                  <span className="stage-preview-badge">
                    <Eye size={13} aria-hidden="true" /> Previewing
                  </span>
                )}
              </div>

              <div className="stage-pet-canvas">
                <div className="stage-spotlight-halo" aria-hidden="true" />
                <div className="stage-pedestal-shadow" aria-hidden="true" />
                <AnimatedPet
                  species={profile.petSpecies ?? "dragon"}
                  size="100%"
                  accessories={previewLayers}
                />
              </div>

              <div className="stage-pet-name-row">
                <h2>{profile.petName}</h2>
              </div>

              {/* Preview save / reset bar */}
              {hasUnsavedChanges && (
                <div className="stage-action-bar">
                  {unownedPreviewItems.length > 0 ? (
                    <p className="stage-unowned-note">
                      Previewing unowned item — buy to equip!
                    </p>
                  ) : (
                    <button
                      type="button"
                      className="primary-button compact"
                      disabled={savingOutfit}
                      onClick={() => void handleSaveOutfit()}
                    >
                      <Save size={15} aria-hidden="true" />
                      <span>{savingOutfit ? "Saving…" : "Save Outfit"}</span>
                    </button>
                  )}
                  <button
                    type="button"
                    className="secondary-button compact"
                    disabled={savingOutfit}
                    onClick={resetPreview}
                  >
                    <RotateCcw size={15} aria-hidden="true" />
                    <span>Reset</span>
                  </button>
                </div>
              )}
            </div>
          </aside>

          {/* ══════════ RIGHT: SHOP & INVENTORY CATALOG ══════════ */}
          <section className="shop-catalog-column" aria-label="Accessories catalog">
            {/* Mode Tabs: Shop vs Inventory */}
            <div className="shop-toolbar">
              <div className="shop-mode-tabs" role="tablist" aria-label="Shop or Inventory">
                <button
                  type="button"
                  role="tab"
                  aria-selected={viewMode === "shop"}
                  className={`mode-tab${viewMode === "shop" ? " active" : ""}`}
                  onClick={() => setViewMode("shop")}
                >
                  <Store size={16} aria-hidden="true" />
                  <span>Shop ({data?.accessories.length ?? 0})</span>
                </button>
                <button
                  type="button"
                  role="tab"
                  aria-selected={viewMode === "inventory"}
                  className={`mode-tab${viewMode === "inventory" ? " active" : ""}`}
                  onClick={() => setViewMode("inventory")}
                >
                  <Package size={16} aria-hidden="true" />
                  <span>My Inventory ({ownedCount})</span>
                </button>
              </div>

              <div className="rarity-filter-pills" aria-label="Filter by rarity">
                {RARITIES.map((r) => (
                  <button
                    key={r}
                    type="button"
                    className={`rarity-pill rarity-${r.toLowerCase()}${rarity === r ? " active" : ""}`}
                    onClick={() => setRarity(r)}
                  >
                    {r === "all" ? "All Rarities" : r}
                  </button>
                ))}
              </div>
            </div>

            {/* Category Navigation */}
            <nav className="category-nav" aria-label="Accessory categories">
              <button
                type="button"
                className={`category-pill${category === "all" ? " active" : ""}`}
                onClick={() => setCategory("all")}
              >
                <Sparkles size={15} aria-hidden="true" />
                <span>All</span>
              </button>
              {(data?.categories ?? []).map((cat) => {
                const Icon = CATEGORY_ICONS[cat.id] ?? Wand2;
                return (
                  <button
                    key={cat.id}
                    type="button"
                    className={`category-pill${category === cat.id ? " active" : ""}`}
                    onClick={() => setCategory(cat.id)}
                  >
                    <Icon size={15} aria-hidden="true" />
                    <span>{cat.label}</span>
                  </button>
                );
              })}
            </nav>

            {/* Accessories Grid */}
            {filteredAccessories.length === 0 ? (
              <div className="shop-empty-state">
                <ShoppingBag size={32} aria-hidden="true" />
                <h3>
                  {viewMode === "inventory"
                    ? "No owned accessories in this filter yet"
                    : "No accessories match these filters"}
                </h3>
                <p>
                  {viewMode === "inventory"
                    ? "Visit the Shop tab to unlock accessories using your earned coins!"
                    : "Try switching categories or rarity filters."}
                </p>
                {viewMode === "inventory" && (
                  <button type="button" className="primary-button compact" onClick={() => setViewMode("shop")}>
                    Browse Shop
                  </button>
                )}
              </div>
            ) : (
              <div className="accessories-grid">
                {filteredAccessories.map((item) => {
                  const isPreviewed = previewMap[item.category] === item.id;
                  const isBusy = busyId === item.id;
                  const canAfford = (data?.coins ?? 0) >= item.price;

                  return (
                    <article
                      key={item.id}
                      className={`accessory-card rarity-${item.rarity.toLowerCase()}${
                        item.equipped ? " is-equipped" : ""
                      }${isPreviewed ? " is-previewed" : ""}`}
                    >
                      <div className="accessory-card-top">
                        <span className={`rarity-badge rarity-${item.rarity.toLowerCase()}`}>
                          {item.rarity}
                        </span>
                        {item.equipped ? (
                          <span className="status-badge equipped">
                            <Check size={12} aria-hidden="true" /> Equipped
                          </span>
                        ) : item.owned ? (
                          <span className="status-badge owned">Owned</span>
                        ) : null}
                      </div>

                      <div className="accessory-thumb-stage">
                        <img src={item.image_url} alt={item.name} loading="lazy" />
                      </div>

                      <div className="accessory-card-body">
                        <h3>{item.name}</h3>
                      </div>

                      <div className="accessory-card-actions">
                        <button
                          type="button"
                          className={`secondary-button compact preview-btn${isPreviewed ? " active" : ""}`}
                          onClick={() => togglePreview(item)}
                          title={isPreviewed ? "Remove from preview" : "Preview on pet"}
                        >
                          <Eye size={14} aria-hidden="true" />
                          <span>{isPreviewed ? "Previewing" : "Preview"}</span>
                        </button>

                        {!item.owned ? (
                          <button
                            type="button"
                            className={`primary-button compact buy-btn${!canAfford ? " insufficient" : ""}`}
                            disabled={isBusy || savingOutfit}
                            onClick={() => void handleBuy(item)}
                          >
                            <Coins size={14} aria-hidden="true" />
                            <span>{isBusy ? "Buying…" : `${item.price}`}</span>
                          </button>
                        ) : item.equipped ? (
                          <button
                            type="button"
                            className="secondary-button compact unequip-btn"
                            disabled={isBusy || savingOutfit}
                            onClick={() => void handleUnequip(item.category, item.id)}
                          >
                            <span>{isBusy ? "…" : "Unequip"}</span>
                          </button>
                        ) : (
                          <button
                            type="button"
                            className="primary-button compact equip-btn"
                            disabled={isBusy || savingOutfit}
                            onClick={() => void handleEquip(item)}
                          >
                            <span>{isBusy ? "Equipping…" : "Equip"}</span>
                          </button>
                        )}
                      </div>
                    </article>
                  );
                })}
              </div>
            )}
          </section>
        </div>
      )}
    </div>
  );
}
