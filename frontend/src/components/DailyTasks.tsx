import { useState } from "react";
import { Link } from "react-router-dom";
import { ArrowRight, Check, Coins } from "lucide-react";
import { ActionIcon } from "./ActionIcon";
import { useWorkspace } from "../hooks/useWorkspace";
import { ProgressBar } from "./ProgressBar";

export function CoinBalance() {
  const { rewards } = useWorkspace();
  return <span className="coin-pill coin-balance" aria-label={rewards ? `${rewards.coins} coins` : "Loading coins"}><Coins aria-hidden="true" />{rewards?.coins ?? "—"}</span>;
}

export function DailyTasks({ showHeading = true }: { showHeading?: boolean }) {
  const { rewards, claimTask, rewardsError: error, refreshRewards } = useWorkspace();
  const day = rewards?.day ?? "";
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<{ day: string; text: string } | null>(null);
  const tasks = rewards?.tasks ?? [];
  const completed = tasks.filter(task => task.completed).length;
  return <section className="daily-tasks" id="daily-tasks" aria-label="Daily tasks">
    <div className="section-heading">{showHeading && <h2>Daily Tasks</h2>}<span>{completed} / {tasks.length}</span></div>
    <ProgressBar value={tasks.length ? completed / tasks.length * 100 : 0} label="Daily tasks completed" />
    <ul className="daily-task-list">{tasks.map(task => <li key={task.id} data-task={task.id}>
      <div className="daily-task-copy"><h3>{task.title}</h3><p>{task.progress} / {task.target} <span>+{task.coins} coins</span></p></div>
      {task.claimed ? <span className="task-claimed"><ActionIcon icon={Check} label="Claimed" /></span> : task.completed ? <button className="primary-button compact" disabled={busy} onClick={async () => { if (busy) return; setBusy(true); try { if (await claimTask(task.id)) setMessage({ day, text: `You earned ${task.coins} coins!` }); } finally { setBusy(false); } }}>Claim {task.coins}</button> : <Link className="secondary-button compact" to={task.to}><ActionIcon icon={ArrowRight} label={"Start: " + task.title} /></Link>}
    </li>)}</ul>
    {!rewards && !error && <p role="status">Loading rewards…</p>}
    <p className="storage-note">Rewards verified and saved to your account. Resets at midnight ({rewards?.timezone ?? "study timezone"}).</p>
    {error ? <p className="form-error" role="alert">{error} <button className="text-action" onClick={() => void refreshRewards()}>Retry</button></p> : message?.day === day && <p className="task-reward-message" role="status">{message.text}</p>}
  </section>;
}
