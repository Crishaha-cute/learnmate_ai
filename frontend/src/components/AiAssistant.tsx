import { useRef, useState } from "react";
import { Link } from "react-router-dom";
import { Send } from "lucide-react";
import { askAssistant, aiError } from "../services/ai";
import { MaterialSelect } from "./MaterialSelect";
import { AnimatedDragon } from "./mascot/AnimatedDragon";

export function AiAssistant({ compact = false, initialMaterial }: { compact?: boolean; initialMaterial?: number }) {
  const [question, setQuestion] = useState("");
  const [source, setSource] = useState<number | undefined>(initialMaterial);
  const [messages, setMessages] = useState<{ role: "user" | "assistant"; text: string }[]>([]);
  const [sources, setSources] = useState<{ id: number; title: string }[]>([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const lock = useRef(false);
  return <section className={`ai-assistant${compact ? " is-compact" : ""}`} aria-label="LearnMate assistant">
    {!compact && <h2>Ask LearnMate</h2>}
    <div className="ai-conversation" role="log" aria-label="Conversation">{messages.map((message, index) => <div className={`ai-message-row ${message.role}`} key={index}>{message.role === "assistant" && <div className="ai-avatar" aria-hidden="true"><AnimatedDragon animation="happy" artwork="portrait" size={42} /></div>}<div className={`ai-message ${message.role}`}><strong>{message.role === "user" ? "You" : "LearnMate"}</strong><p className="note-content">{message.text}</p></div></div>)}</div>
    <form className="standard-form" onSubmit={async event => {
      event.preventDefault(); if (lock.current || question.trim().length < 3) return;
      lock.current = true; setBusy(true); setError(""); const text = question.trim();
      try {
        const response = await askAssistant(text, source, messages.slice(-8));
        setMessages(current => [...current.slice(-8), { role: "user", text }, { role: "assistant", text: response.data.answer }]); setSources(response.data.sources); setQuestion("");
      } catch (err) { setError(aiError(err)); } finally { lock.current = false; setBusy(false); }
    }}>{!compact && <MaterialSelect value={source} onChange={setSource} optional />}<label className="sr-only" htmlFor="assistant-question">Message</label><div className="ai-composer"><textarea id="assistant-question" required minLength={3} maxLength={4000} rows={compact ? 2 : 3} value={question} onChange={event => setQuestion(event.target.value)} disabled={busy} placeholder="Ask about your progress, pet, or lesson…" /><button className="primary-button ai-submit" type="submit" disabled={busy || question.trim().length < 3} aria-label={busy ? "Sending message" : "Send message"}>{busy ? "Thinking…" : <><Send aria-hidden="true" /> <span>Send</span></>}</button></div></form>
    {error && <p className="form-error" role="alert">{error}</p>}
    {sources.length > 0 && <div className="ai-sources"><span>Sources</span>{sources.map(item => <Link key={item.id} to={`/documents?document=${item.id}`}>{item.title}</Link>)}</div>}
  </section>;
}
