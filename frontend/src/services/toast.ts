export type ToastVariant = "error" | "success" | "info" | "warning";

export interface ToastItem {
  id: string;
  message: string;
  variant: ToastVariant;
}

type Listener = (items: ToastItem[]) => void;

const listeners = new Set<Listener>();
let items: ToastItem[] = [];
let lastMessage = "";
let lastTime = 0;

function emit() {
  for (const listener of listeners) {
    listener(items);
  }
}

export function pushToast(message: string, variant: ToastVariant = "info"): string | null {
  const clean = message.trim();
  if (!clean) return null;

  const now = Date.now();
  if (clean === lastMessage && now - lastTime < 1500) {
    return null;
  }
  lastMessage = clean;
  lastTime = now;

  const id = `${now}-${Math.random().toString(36).slice(2, 8)}`;
  items = [...items.slice(-2), { id, message: clean, variant }];
  emit();
  return id;
}

export function dismissToast(id: string): void {
  items = items.filter((item) => item.id !== id);
  emit();
}

export function subscribeToToasts(listener: Listener): () => void {
  listeners.add(listener);
  listener(items);
  return () => {
    listeners.delete(listener);
  };
}

export const toast = {
  success: (message: string) => pushToast(message, "success"),
  error: (message: string) => pushToast(message, "error"),
  info: (message: string) => pushToast(message, "info"),
  warning: (message: string) => pushToast(message, "warning"),
};
