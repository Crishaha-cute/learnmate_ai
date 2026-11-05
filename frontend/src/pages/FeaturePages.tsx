import { useState, type FormEvent } from "react";
import { Link, useNavigate } from "react-router-dom";
import { Download, LogOut, Settings, ShieldCheck } from "lucide-react";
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
  return <div className="page feature-page"><div className="page-heading"><div><p>Your account</p><h1>Profile</h1></div></div><section className="study-result"><form className="standard-form" onSubmit={save}><label>Full name<input required maxLength={80} autoComplete="name" value={fullName} onChange={event => setFullName(event.target.value)} /></label><label>Email address<input type="email" value={profile.email} readOnly /><small>Account email</small></label><label>Pet name<input required minLength={1} maxLength={20} value={petName} onChange={event => setPetName(event.target.value)} /></label><button className="primary-button" disabled={saving}>{saving ? "Saving..." : "Save profile"}</button>{message && <p role="status">{message}</p>}</form></section><section className="settings-list"><button onClick={() => update(current => ({ ...current, reminders: !current.reminders }))}><span><strong>In-app reminders</strong><small>{workspace.reminders ? "Your daily tasks appear in notifications" : "Daily task reminders are off"}</small></span><em>{workspace.reminders ? "On" : "Off"}</em></button><button onClick={() => setPrivacy(true)}><ShieldCheck /><span><strong>Privacy and storage</strong><small>Review where your data is saved</small></span></button><Link className="settings-link" to="/settings"><Settings /><span>Preferences and data</span></Link></section>{privacy && <Modal title="Privacy and storage" onClose={() => setPrivacy(false)}><p>Your account, pet, subjects, notes, and document metadata are saved in the database. Uploaded files are held in private server storage and can only be downloaded by their owner. Nothing is sent to an AI service.</p><p>Sign-in uses a server session. Flashcards, review history, care preferences, and demo rewards remain in this browser. Earlier browser-only materials are preserved for export and download.</p><Link className="secondary-button" to="/settings" onClick={() => setPrivacy(false)}>Manage saved data</Link></Modal>}</div>;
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
      setMessage("Study data exported. Document files must be downloaded separately from your library.");
    } catch (err) { setMessage(err instanceof Error ? err.message : "Could not export your study data."); }
    finally { setBusy(false); }
  };
  const clearData = async () => {
    if (busy || !window.confirm("Clear local preferences, flashcards, and review history on this device? Your server account, pet, and private library will remain. Earlier browser-only materials are also preserved. This cannot be undone.")) return;
    setBusy(true);
    if (update(() => emptyWorkspace())) { resetDemo(); navigate("/dashboard", { replace: true }); }
    setBusy(false);
  };
  return <div className="page feature-page"><div className="page-heading"><div><p>Your study preferences</p><h1>Settings</h1></div></div><section className="study-result"><h2>Daily tasks</h2><p>Complete {dailyTaskDefinitions.length} tasks each day and claim up to {dailyTaskDefinitions.reduce((total, task) => total + task.coins, 0)} coins.</p><Link className="text-action" to="/dashboard#daily-tasks">View daily tasks</Link><label className="preference-toggle"><input type="checkbox" checked={workspace.reminders} onChange={event => { const checked = event.target.checked; update(current => ({ ...current, reminders: checked })); }} />Show daily task reminders in the app</label></section>{message && <p className="notice" role="status">{message}</p>}<section className="settings-list"><button disabled={busy} onClick={exportData}><Download /><span><strong>Export study data</strong><small>Download profile, notes, flashcards, and progress as JSON</small></span></button><button disabled={signingOut} onClick={signOut}><LogOut /><span><strong>Sign out</strong><small>Keep your saved data on this device</small></span></button><button className="danger-row" disabled={busy} onClick={clearData}><span><strong>{busy ? "Deleting…" : "Clear local study data"}</strong><small>Requires confirmation</small></span></button></section><p className="storage-note">Your account, pet, and study library are stored on the server. Flashcards, review history, care preferences, and demo rewards remain on this device. Clearing local data preserves your server records and earlier browser-only materials.</p></div>;
}
