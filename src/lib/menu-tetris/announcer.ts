export interface AnnouncerOptions {
  say: (text: string) => void;
  gap?: number;
  limit?: number;
}

interface Pending {
  key: string;
  text: string;
  isTransient: boolean;
}

export interface Announcer {
  push: (text: string, key?: string, isTransient?: boolean) => void;
  stop: () => void;
}

export function createAnnouncer({
  say,
  gap = 900,
  limit = 3,
}: AnnouncerOptions): Announcer {
  let queue: Pending[] = [];
  let timer: ReturnType<typeof setTimeout> | null = null;
  let held = -Infinity;

  function schedule() {
    if (timer || queue.length === 0) return;
    const wait = held + gap - Date.now();
    if (wait <= 0) flush();
    else timer = setTimeout(flush, wait);
  }

  function flush() {
    timer = null;
    const head = queue.shift();
    if (!head) return;
    say(head.text);
    if (!head.isTransient) held = Date.now();
    schedule();
  }

  function push(text: string, key = text, isTransient = false) {
    const same = queue.find((pending) => pending.key === key);
    if (same) {
      same.text = text;
      same.isTransient = isTransient;
    } else {
      queue.push({ key, text, isTransient });
    }
    if (queue.length > limit) queue = queue.slice(-limit);
    schedule();
  }

  function stop() {
    if (timer) clearTimeout(timer);
    timer = null;
    queue = [];
    held = -Infinity;
  }

  return { push, stop };
}
