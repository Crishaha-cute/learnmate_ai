import { useState } from "react";
import { equipCosmetic } from "../services/rewards";
import { aiError } from "../services/ai";
import { useWorkspace } from "../hooks/useWorkspace";
import { useDemo } from "../hooks/useDemo";

export function PetCosmetics() {
  const { rewards, refreshRewards, rewardsError } = useWorkspace();
  const { pet, refreshPet } = useDemo();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const equip = async (id: string) => {
    if (busy) return; setBusy(true); setError("");
    try { await equipCosmetic(id); await Promise.all([refreshRewards(), refreshPet(true)]); }
    catch (err) { setError(aiError(err)); } finally { setBusy(false); }
  };
  return <section aria-label="Pet cosmetics"><CoinNote coins={rewards?.coins} /><div className="theme-options">{rewards?.cosmetics.map(item => <button key={item.id} className={`secondary-button${item.type === "theme" ? ` pet-theme-${item.id}` : ""}`} disabled={busy} aria-pressed={item.type === "theme" ? pet?.theme === item.id : pet?.accessory === item.id} onClick={() => void equip(item.id)}>{item.name} · {item.owned ? "Equip" : `${item.cost} coins`}</button>)}{pet?.accessory && <button className="secondary-button" disabled={busy} onClick={() => void equip("none")}>Remove accessory</button>}</div>{(error || rewardsError) && <p className="form-error" role="alert">{error || rewardsError}</p>}</section>;
}
function CoinNote({ coins }: { coins: number | undefined }) { return <p>{coins === undefined ? "Loading coins…" : `${coins} coins available`}</p>; }

export function PetAccessory({ item }: { item: string | null | undefined }) {
  if (!item) return null;
  return <span className={`pet-accessory pet-accessory-${item}`} role="img" aria-label={item}>{item === "ribbon" ? <svg viewBox="0 0 48 24" aria-hidden="true"><path d="M24 12 5 2v20l19-10L43 2v20L24 12" fill="#ce5b91" stroke="#933565" strokeWidth="2"/><circle cx="24" cy="12" r="5" fill="#ee8bbb" /></svg> : <svg viewBox="0 0 48 48" aria-hidden="true"><path d="m24 3 5 16 16 5-16 5-5 16-5-16-16-5 16-5Z" fill="#e9b940"/><path d="m8 1 2 5 5 2-5 2-2 5-2-5-5-2 5-2Z" fill="#f6d976"/></svg>}</span>;
}
