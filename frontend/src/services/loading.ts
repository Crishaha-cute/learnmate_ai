let pending = 0;
let visible = false;
let timer: ReturnType<typeof setTimeout> | undefined;
const listeners = new Set<() => void>();

function publish(value: boolean) {
  if (visible === value) return;
  visible = value;
  listeners.forEach(listener => listener());
}

export const loadingStore = {
  subscribe(listener: () => void) {
    listeners.add(listener);
    return () => { listeners.delete(listener); };
  },
  getSnapshot: () => visible,
};

/** Keep one indicator visible until all overlapping operations settle. */
export async function trackLoading<T>(operation: () => Promise<T>): Promise<T> {
  pending++;
  if (pending === 1) timer = setTimeout(() => publish(true), 300);
  try {
    return await operation();
  } finally {
    pending--;
    if (pending === 0) {
      clearTimeout(timer);
      publish(false);
    }
  }
}
