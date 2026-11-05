import { useRef, useState, type FormEvent } from "react";
import { Link } from "react-router-dom";
import { Search } from "lucide-react";
import { AnimatedPet } from "../components/AnimatedPet";
import { useDemo } from "../hooks/useDemo";
import { listMaterials } from "../services/library";
import type { LibraryPage } from "../types/library";

export function StudyAssistantPage() {
  const { profile } = useDemo();
  const [question, setQuestion] = useState("");
  const [results, setResults] = useState<LibraryPage | null>(null);
  const [search, setSearch] = useState("");
  const [page, setPage] = useState(1);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const version = useRef(0);
  const runSearch = async (text: string, nextPage = 1) => {
    const current = ++version.current; setBusy(true); setError("");
    try { const response = await listMaterials({ text, page: nextPage }); if (version.current === current) { setResults(response); setSearch(text); setPage(nextPage); } }
    catch (err) { if (version.current === current) setError(err instanceof Error ? err.message : "Could not search notes."); }
    finally { if (version.current === current) setBusy(false); }
  };
  const submit = (event: FormEvent) => { event.preventDefault(); if (!busy) void runSearch(question.trim()); };
  return <div className="page feature-page"><div className="page-heading"><div><p>Find answers in your own notes</p><h1>Study Assistant</h1></div></div><AnimatedPet species={profile.petSpecies ?? "dragon"} animation="studying" size={140} className="center-mascot" /><p className="storage-note">Search the text in your private notes and extracted documents. This is keyword search; AI-generated explanations are not connected.</p><form className="standard-form" onSubmit={submit}><label>What are you looking for?<input value={question} onChange={event => setQuestion(event.target.value)} required minLength={3} maxLength={200} /></label><button className="primary-button" disabled={busy}><Search />{busy ? "Searching…" : "Search my notes"}</button></form>{error && <p className="form-error" role="alert">{error}</p>}{!busy && results && <section className="search-results" aria-live="polite"><h2>{results.data.length ? "Relevant notes" : "No matching notes"}</h2>{results.data.length ? results.data.map(item => <article className="study-result" key={item.id}><h3>{item.title}</h3><p className="note-content">{item.excerpt || "No extracted text. Open your saved documents to download this file."}</p><Link className="text-action" to="/quizzes#documents">Open saved documents</Link></article>) : <p>Try a more specific keyword or <Link className="text-action" to="/quizzes">upload a document</Link>.</p>}{results.meta.last_page > 1 && <nav className="library-pagination" aria-label="Search pages"><button className="secondary-button" disabled={page <= 1 || busy} onClick={() => void runSearch(search, page - 1)}>Previous</button><span>Page {page} of {results.meta.last_page}</span><button className="secondary-button" disabled={page >= results.meta.last_page || busy} onClick={() => void runSearch(search, page + 1)}>Next</button></nav>}</section>}</div>;
}
