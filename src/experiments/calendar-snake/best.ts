const STORAGE_KEY = "calendar-snake:best";

export interface BestScore {
  get: () => number;
  getServer: () => number;
  record: (score: number) => void;
  subscribe: (listener: () => void) => () => void;
}

function read() {
  try {
    const value = Number(localStorage.getItem(STORAGE_KEY));
    return Number.isInteger(value) && value > 0 ? value : 0;
  } catch {
    return 0;
  }
}

export function createBestScore(): BestScore {
  let best: number | null = null;
  const listeners = new Set<() => void>();

  function get() {
    best ??= read();
    return best;
  }

  function notify() {
    for (const listener of listeners) listener();
  }

  function onStorage(event: StorageEvent) {
    if (event.key !== STORAGE_KEY) return;
    best = read();
    notify();
  }

  return {
    get,
    getServer: () => 0,
    record(score) {
      if (score <= get()) return;
      best = score;
      try {
        localStorage.setItem(STORAGE_KEY, String(score));
      } catch {}
      notify();
    },
    subscribe(listener) {
      if (listeners.size === 0) window.addEventListener("storage", onStorage);
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
        if (listeners.size === 0) {
          window.removeEventListener("storage", onStorage);
        }
      };
    },
  };
}
