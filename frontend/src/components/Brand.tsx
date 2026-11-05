import { BookOpen } from "lucide-react";
export function Brand({ compact = false }: { compact?: boolean }) { return <div className="brand" aria-label="LearnMate AI"><span className="brand-mark"><BookOpen aria-hidden="true" /></span>{!compact && <span>LearnMate <b>AI</b></span>}</div>; }
