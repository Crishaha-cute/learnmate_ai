import { EmailVerificationNotice } from "./RecoveryPages";
import { useState, type FormEvent } from "react";
import { Link, useNavigate } from "react-router-dom";
import { Download, LogOut, Settings, ShieldCheck, Trophy } from "lucide-react";
import { Modal } from "../components/Modal";
import { useAuth } from "../hooks/useAuth";
import { useDemo } from "../hooks/useDemo";
import { useWorkspace } from "../hooks/useWorkspace";
import { emptyWorkspace, legacyMaterials } from "../services/workspace";
import { getMaterial, listMaterials } from "../services/library";
import { dailyTaskDefinitions } from "../services/dailyTasks";
import type { StudyMaterial } from "../types/library";

export function ProfilePage() {
  const { profile, namePet } = useDemo();
  const { updateName } = useAuth();
  const [saving, setSaving] = useState(false);
  const { workspace, update } = useWorkspace();
  const [fullName, setFullName] = useState(profile.fullName);
  const [petName, setPetName] = useState(profile.petName);
  const [message, setMessage] = useState("");
  const [privacy, setPrivacy] = useState(false);
  const save = async (event: FormEvent) => {
    event.preventDefault();
    if (!fullName.trim() || petName.trim().length < 1) { setMessage("Enter your name and a pet name of 1–20 characters."); return; }
    if (saving) return;
    setSaving(true);
    try { await updateName(fullName); if (await namePet(petName)) setMessage("Profile updated."); else setMessage("Account name saved, but the pet name could not be saved. Please retry."); }
    catch (err) { setMessage(err instanceof Error ? err.message : "Could not save profile."); }
    finally { setSaving(false); }
  };
  return <div className="page feature-page"><div className="page-heading"><div><h1>Profile</h1></div></div><EmailVerificationNotice /><section className="study-result"><form className="standard-form" onSubmit={save}><label>Full name<input required maxLength={80} autoComplete="name" value={fullName} onChange={event => setFullName(event.target.value)} /></label><label>Email address<input type="email" value={profile.email} readOnly /></label><label>Pet name<input required minLength={1} maxLength={20} value={petName} onChange={event => setPetName(event.target.value)} /></label><button className="primary-button" disabled={saving}>{saving ? "Saving..." : "Save"}</button>{message && <p role="status">{message}</p>}</form></section><section className="settings-list"><button onClick={() => update(current => ({ ...current, reminders: !current.reminders }))}><span><strong>Reminders</strong><small>{workspace.reminders ? "Daily tasks" : "Off"}</small></span><em>{workspace.reminders ? "On" : "Off"}</em></button><button onClick={() => setPrivacy(true)}><ShieldCheck /><span><strong>Privacy & storage</strong></span></button><Link className="settings-link" to="/settings"><Settings /><span>Settings</span></Link></section>{privacy && <Modal title="Privacy & storage" onClose={() => setPrivacy(false)}><p>Account, pet, and documents are stored privately on the server. Only you can download your files. AI tools send the chosen document or relevant lesson text to Gemini when you request them.</p><p>Flashcards, learning reviews, earned coins, and cosmetics are saved to your account. Pet care and older device-only materials remain local.</p><Link className="secondary-button" to="/settings" onClick={() => setPrivacy(false)}>Data settings</Link></Modal>}</div>;
}

export function LeaderboardPage() {
  return <div className="page feature-page">
    <div className="page-heading"><div><h1>Leaderboard</h1></div></div>
    <section className="study-result empty-state">
      <Trophy aria-hidden="true" />
      <h2>Rankings aren’t available yet</h2>
      <p>Leaderboard rankings are not enabled yet. Your quiz results are saved privately.</p>
      <Link className="text-action" to="/progress">View your study progress</Link>
    </section>
  </div>;
}

export function SettingsPage() {
  const { profile, resetDemo } = useDemo();
  const { logout } = useAuth();
  const [signingOut, setSigningOut] = useState(false);
  const signOut = async () => { if (signingOut) return; setSigningOut(true); try { await logout(); navigate("/login"); } catch (err) { setMessage(err instanceof Error ? err.message : "Could not sign out."); } finally { setSigningOut(false); } };
  const { workspace, update } = useWorkspace();
  const navigate = useNavigate();
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);
  const exportData = async () => {
    if (busy) return;
    setBusy(true);
    try {
      const materials: StudyMaterial[] = [];
      let page = 1;
      let lastPage = 1;
      do {
        const response = await listMaterials({ page });
        lastPage = response.meta.last_page;
        const details = await Promise.all(response.data.map(item => getMaterial(item.id)));
        materials.push(...details.map(item => item.data));
        page++;
      } while (page <= lastPage);
      const url = URL.createObjectURL(new Blob([JSON.stringify({ exportedAt: new Date().toISOString(), profile, workspace: { ...workspace, materials: [] }, materials, legacyMaterials: legacyMaterials(profile.email) }, null, 2)], { type: "application/json" }));
      const link = document.createElement("a"); link.href = url; link.download = "learnmate-study-data.json"; link.click();
      window.setTimeout(() => URL.revokeObjectURL(url), 1000);
      setMessage("Exported. Download document files separately.");
    } catch (err) { setMessage(err instanceof Error ? err.message : "Could not export your study data."); }
    finally { setBusy(false); }
  };
  const clearData = async () => {
    if (busy || !window.confirm("Clear local preferences, flashcards, and review history on this device? Your server account, pet, and private library will remain. Earlier browser-only materials are also preserved. This cannot be undone.")) return;
    setBusy(true);
    if (update(() => emptyWorkspace())) { resetDemo(); navigate("/dashboard", { replace: true }); }
    setBusy(false);
  };
  return <div className="page feature-page"><div className="page-heading"><div><h1>Settings</h1></div></div><section className="study-result"><h2>Daily tasks</h2><p>{dailyTaskDefinitions.length} tasks / {dailyTaskDefinitions.reduce((total, task) => total + task.coins, 0)} coins available daily through verified tasks.</p><Link className="text-action" to="/dashboard#daily-tasks">Tasks</Link><label className="preference-toggle"><input type="checkbox" checked={workspace.reminders} onChange={event => { const checked = event.target.checked; update(current => ({ ...current, reminders: checked })); }} />Task reminders</label></section>{message && <p className="notice" role="status">{message}</p>}<section className="settings-list"><button disabled={busy} onClick={exportData}><Download /><span><strong>Export data</strong><small>JSON download</small></span></button><button disabled={signingOut} onClick={signOut}><LogOut /><span><strong>Sign out</strong></span></button><button className="danger-row" disabled={busy} onClick={clearData}><span><strong>{busy ? "Deleting…" : "Clear device data"}</strong><small>Requires confirmation</small></span></button></section><p className="storage-note">Your account, pet, library, flashcards, learning reviews, coins, and cosmetics are saved on the server. Clearing device data removes local preferences and legacy data.</p></div>;
}
