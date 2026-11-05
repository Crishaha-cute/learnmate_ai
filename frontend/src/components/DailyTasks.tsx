import { useState } from "react";
import { Link } from "react-router-dom";
import { ArrowRight, Check, Coins } from "lucide-react";
import { ActionIcon } from "./ActionIcon";
import { useWorkspace } from "../hooks/useWorkspace";
import { getCoinBalance, getDailyTasks } from "../services/dailyTasks";
import { ProgressBar } from "./ProgressBar";

export function CoinBalance() {
  const { workspace } = useWorkspace();
  return <span className="coin-pill coin-balance" aria-label={`${getCoinBalance(workspace)} coins`}><Coins aria-hidden="true" />{getCoinBalance(workspace)}</span>;
}

export function DailyTasks({ showHeading = true }: { showHeading?: boolean }) {
  const { workspace, claimTask, error, day } = useWorkspace();
  const [message, setMessage] = useState<{ day: string; text: string } | null>(null);
  const tasks = getDailyTasks(workspace);
  const completed = tasks.filter(task => task.completed).length;
  return <section className="daily-tasks" id="daily-tasks" aria-label="Daily tasks">
    <div className="section-heading">{showHeading && <h2>Daily Tasks</h2>}<span>{completed} / {tasks.length}</span></div>
    <ProgressBar value={completed / tasks.length * 100} label="Daily tasks completed" />
    <ul className="daily-task-list">{tasks.map(task => <li key={task.id} data-task={task.id}>
      <div className="daily-task-copy"><h3>{task.title}</h3><p>{task.progress} / {task.target} <span>+{task.coins} coins</span></p></div>
      {task.claimed ? <span className="task-claimed"><ActionIcon icon={Check} label="Claimed" /></span> : task.completed ? <button className="primary-button compact" onClick={() => { if (claimTask(task.id)) setMessage({ day, text: `You earned ${task.coins} coins!` }); }}>Claim {task.coins}</button> : <Link className="secondary-button compact" to={task.to}><ActionIcon icon={ArrowRight} label={"Start: " + task.title} /></Link>}
    </li>)}</ul>
    <p className="storage-note">Resets at midnight. Up to {tasks.reduce((total, task) => total + task.coins, 0)} demo coins/day, saved on this device.</p>
    {error ? <p className="form-error" role="alert">{error}</p> : message?.day === day && <p className="task-reward-message" role="status">{message.text}</p>}
  </section>;
}
