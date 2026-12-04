// One shared 1-second ticker for every live clock on the page (PromiseClock, SessionExpiryWarning).
// Used through useSyncExternalStore so components stay pure during render.

type Listener = () => void;

const listeners = new Set<Listener>();
let timer: ReturnType<typeof setInterval> | null = null;

export function subscribeClock(listener: Listener): () => void {
  listeners.add(listener);
  if (timer === null) {
    timer = setInterval(() => {
      for (const l of listeners) l();
    }, 1000);
  }
  return () => {
    listeners.delete(listener);
    if (listeners.size === 0 && timer !== null) {
      clearInterval(timer);
      timer = null;
    }
  };
}

/** Whole seconds, so the snapshot is stable between ticks. */
export function clockSnapshot(): number {
  return Math.floor(Date.now() / 1000) * 1000;
}
