import type { LucideIcon } from "lucide-react";

/** Compact action content with a tooltip and a screen-reader name. */
export function ActionIcon({ icon: Icon, label }: { icon: LucideIcon; label: string }) {
  return <span className="action-icon-content" title={label}><Icon aria-hidden="true" /><span className="sr-only">{label}</span></span>;
}
