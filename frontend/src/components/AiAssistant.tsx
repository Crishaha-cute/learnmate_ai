import { useCallback, useEffect, useRef, useState, type KeyboardEvent } from "react";
import { Link } from "react-router-dom";
import { Send, Sparkles, ChevronDown } from "lucide-react";
import { askAssistant, aiError } from "../services/ai";
import { useAuth } from "../hooks/useAuth";
import { MaterialSelect } from "./MaterialSelect";
import { PetArtwork } from "./PetArtwork";
import "./AiAssistant.css";

interface Message {
  role: "user" | "assistant";
  text: string;
  time: string;
}

interface SourceItem {
  id: number;
  title: string;
}

interface StoredChat {
  messages: Message[];
  sources: SourceItem[];
}

const NOW = () => new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });

function readStoredChat(key: string): StoredChat {
  try {
    const raw = sessionStorage.getItem(key);
    if (!raw) return { messages: [], sources: [] };
    const parsed = JSON.parse(raw) as Partial<StoredChat>;
    const messages = Array.isArray(parsed.messages)
      ? parsed.messages.filter((m): m is Message =>
          Boolean(m && (m.role === "user" || m.role === "assistant") && typeof m.text === "string" && typeof m.time === "string")
        )
      : [];
    const sources = Array.isArray(parsed.sources)
      ? parsed.sources.filter((s): s is SourceItem =>
          Boolean(s && typeof s.id === "number" && typeof s.title === "string")
        )
      : [];
    return { messages, sources };
  } catch {
    return { messages: [], sources: [] };
  }
}

export function AiAssistant({ compact = false, initialMaterial }: { compact?: boolean; initialMaterial?: number }) {
  const { user } = useAuth();
  const storageKey = `learnmate:recent-chat:${user?.id ?? "guest"}`;
  const [question, setQuestion] = useState("");
  const [source, setSource] = useState<number | undefined>(initialMaterial);
  const [messages, setMessages] = useState<Message[]>(() => readStoredChat(storageKey).messages);
  const [sources, setSources] = useState<SourceItem[]>(() => readStoredChat(storageKey).sources);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [sourcesExpanded, setSourcesExpanded] = useState(false);
  const lock = useRef(false);
  const scrollRef = useRef<HTMLDivElement>(null);
  const textareaRef = useRef<HTMLTextAreaElement>(null);

  /* Auto-scroll on new messages */
  const scrollToBottom = useCallback(() => {
    const el = scrollRef.current;
    if (el) el.scrollTo({ top: el.scrollHeight, behavior: "smooth" });
  }, []);

  useEffect(() => {
    try {
      sessionStorage.setItem(storageKey, JSON.stringify({ messages, sources }));
    } catch {
      /* Ignore storage quota errors. */
    }
  }, [storageKey, messages, sources]);

  useEffect(() => { scrollToBottom(); }, [messages, busy, scrollToBottom]);

  /* Auto-resize textarea */
  const resizeTextarea = useCallback(() => {
    const ta = textareaRef.current;
    if (!ta) return;
    ta.style.height = "auto";
    ta.style.height = `${Math.min(ta.scrollHeight, compact ? 80 : 120)}px`;
  }, [compact]);

  const send = async (text: string) => {
    if (lock.current || text.length < 3) return;
    lock.current = true;
    setBusy(true);
    setError("");
    try {
      const history = messages.slice(-8).map(m => ({ role: m.role, text: m.text }));
      const response = await askAssistant(text, source, history);
      setMessages(current => [
        ...current.slice(-8),
        { role: "user", text, time: NOW() },
        { role: "assistant", text: response.data.answer, time: NOW() },
      ]);
      setSources(response.data.sources);
      setSourcesExpanded(false);
      setQuestion("");
      if (textareaRef.current) { textareaRef.current.style.height = "auto"; }
    } catch (err) {
      setError(aiError(err));
    } finally {
      lock.current = false;
      setBusy(false);
    }
  };

  const handleSubmit = (event: React.FormEvent) => {
    event.preventDefault();
    void send(question.trim());
  };

  const handleKeyDown = (event: KeyboardEvent<HTMLTextAreaElement>) => {
    if (event.key === "Enter" && !event.shiftKey) {
      event.preventDefault();
      if (!busy && question.trim().length >= 3) void send(question.trim());
    }
  };

  const hasMessages = messages.length > 0;

  return (
    <section className={`chat-assistant${compact ? " chat-compact" : ""}`} aria-label="LearnMate assistant">
      {!compact && (
        <h2 className="chat-title">
          <span className="chat-title-avatar" aria-hidden="true">
            <PetArtwork species="dragon" size="sm" />
          </span>
          Ask LearnMate
        </h2>
      )}

      {/* Messages area */}
      <div className="chat-messages" ref={scrollRef} role="log" aria-label="Conversation">
        {!hasMessages && (
          <div className="chat-welcome">
            <h3 className="chat-welcome-title">{compact ? "How can I help?" : "Hi! I'm your study buddy 🎓"}</h3>
            {!compact && <p className="chat-welcome-subtitle">Ask me anything about your lessons, notes, or study progress.</p>}
          </div>
        )}

        {messages.map((message, index) => (
          <div className={`chat-bubble-row chat-bubble-${message.role}`} key={index}>
            {message.role === "assistant" && (
              <div className="chat-avatar" aria-hidden="true">
                <PetArtwork species="dragon" size="sm" />
              </div>
            )}
            <div className="chat-bubble-wrapper">
              <div className={`chat-bubble chat-bubble--${message.role}`}>
                <p>{message.text}</p>
              </div>
              <span className="chat-time">{message.time}</span>
            </div>
          </div>
        ))}

        {/* Typing indicator */}
        {busy && (
          <div className="chat-bubble-row chat-bubble-assistant">
            <div className="chat-avatar" aria-hidden="true">
              <PetArtwork species="dragon" size="sm" />
            </div>
            <div className="chat-bubble-wrapper">
              <div className="chat-bubble chat-bubble--assistant chat-typing">
                <span className="typing-dot" />
                <span className="typing-dot" />
                <span className="typing-dot" />
              </div>
            </div>
          </div>
        )}
      </div>

      {/* Sources */}
      {sources.length > 0 && (
        <div className={`chat-sources${sourcesExpanded ? " is-expanded" : ""}`}>
          <Sparkles className="chat-sources-icon" aria-hidden="true" />
          <span>Sources:</span>
          <Link to={`/documents?document=${sources[0].id}`} className="chat-source-link">{sources[0].title}</Link>
          {sources.length > 1 && !sourcesExpanded && (
            <button type="button" className="chat-sources-toggle" onClick={() => setSourcesExpanded(true)}>
              +{sources.length - 1} more <ChevronDown className="chat-sources-chevron" aria-hidden="true" />
            </button>
          )}
          {sourcesExpanded && sources.slice(1).map(item => (
            <Link key={item.id} to={`/documents?document=${item.id}`} className="chat-source-link">{item.title}</Link>
          ))}
        </div>
      )}

      {/* Error */}
      {error && <p className="chat-error" role="alert">{error}</p>}

      {/* Composer */}
      <form className="chat-composer" onSubmit={handleSubmit}>
        {!compact && <MaterialSelect value={source} onChange={setSource} optional />}
        <div className="chat-input-row">
          <textarea
            ref={textareaRef}
            id="assistant-question"
            className="chat-textarea"
            required
            minLength={3}
            maxLength={4000}
            rows={1}
            value={question}
            onChange={event => { setQuestion(event.target.value); resizeTextarea(); }}
            onKeyDown={handleKeyDown}
            disabled={busy}
            placeholder={compact ? "Type a message…" : "Ask about your progress, pet, or lesson…"}
            aria-label="Message"
          />
          <button
            className="chat-send"
            type="submit"
            disabled={busy || question.trim().length < 3}
            aria-label={busy ? "Sending message" : "Send message"}
          >
            <Send aria-hidden="true" />
          </button>
        </div>
        {!compact && <p className="chat-hint">Press Enter to send, Shift+Enter for new line</p>}
      </form>
    </section>
  );
}
