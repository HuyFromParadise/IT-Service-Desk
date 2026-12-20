export const REALTIME_VISIBLE_INTERVAL_MS = 10_000;
export const REALTIME_BACKGROUND_INTERVAL_MS = 30_000;

export type RealtimeSyncReason = "poll" | "resume" | "reconnect";

export interface RealtimeSyncEvent {
  type: "sync";
  reason: RealtimeSyncReason;
}

export type RealtimeEvent = RealtimeSyncEvent;
export type RealtimeListener = (event: RealtimeEvent) => void;

/**
 * Transport-agnostic realtime contract. The polling implementation below is
 * the only adapter today; a STOMP/WebSocket adapter can later emit the same
 * sync events without changing consumers.
 */
export interface RealtimeClient {
  start: () => void;
  stop: () => void;
  subscribe: (listener: RealtimeListener) => () => void;
}

export interface PollingRealtimeOptions {
  /** Poll interval while the page is visible and focused. Defaults to 10s. */
  visibleIntervalMs?: number;
  /** Poll interval while visible but unfocused. Defaults to 30s. */
  backgroundIntervalMs?: number;
  /** Injectable for tests. */
  document?: Document;
  window?: Window;
}

const RESUME_COALESCE_MS = 100;

/**
 * Visibility-aware polling adapter:
 * - visible + focused: 10s
 * - visible + unfocused: 30s
 * - hidden: paused; resumes immediately when visible or focused again
 * - browser `online` event: immediate reconnect sync
 */
export function createPollingRealtime(
  options: PollingRealtimeOptions = {},
): RealtimeClient {
  const doc =
    options.document ??
    (typeof document !== "undefined" ? document : undefined);
  const win =
    options.window ?? (typeof window !== "undefined" ? window : undefined);
  const visibleIntervalMs =
    options.visibleIntervalMs ?? REALTIME_VISIBLE_INTERVAL_MS;
  const backgroundIntervalMs =
    options.backgroundIntervalMs ?? REALTIME_BACKGROUND_INTERVAL_MS;

  const listeners = new Set<RealtimeListener>();
  let started = false;
  let timer: ReturnType<typeof setTimeout> | null = null;
  let lastResumeAt = Number.NEGATIVE_INFINITY;

  const isHidden = () => doc?.visibilityState === "hidden";
  const isFocused = () => {
    if (!doc) return true;
    return typeof doc.hasFocus === "function" ? doc.hasFocus() : true;
  };

  function clearTimer() {
    if (timer !== null) {
      clearTimeout(timer);
      timer = null;
    }
  }

  function emit(event: RealtimeEvent) {
    for (const listener of [...listeners]) {
      try {
        listener(event);
      } catch {
        // A failing listener must not break the scheduler for others.
      }
    }
  }

  function schedule() {
    clearTimer();
    if (!started || isHidden()) return;
    const delay = isFocused() ? visibleIntervalMs : backgroundIntervalMs;
    timer = setTimeout(() => {
      timer = null;
      if (!started || isHidden()) return;
      emit({ type: "sync", reason: "poll" });
      schedule();
    }, delay);
  }

  function emitResume() {
    const now = Date.now();
    if (now - lastResumeAt >= RESUME_COALESCE_MS) {
      lastResumeAt = now;
      emit({ type: "sync", reason: "resume" });
    }
    schedule();
  }

  function handleVisibilityChange() {
    if (!started) return;
    if (isHidden()) {
      lastResumeAt = Number.NEGATIVE_INFINITY;
      clearTimer();
      return;
    }
    emitResume();
  }

  function handleFocus() {
    if (!started || isHidden()) return;
    emitResume();
  }

  function handleBlur() {
    if (!started || isHidden()) return;
    schedule();
  }

  function handleOnline() {
    if (!started || isHidden()) return;
    emit({ type: "sync", reason: "reconnect" });
    schedule();
  }

  return {
    start() {
      if (started) return;
      started = true;
      doc?.addEventListener("visibilitychange", handleVisibilityChange);
      win?.addEventListener("focus", handleFocus);
      win?.addEventListener("blur", handleBlur);
      win?.addEventListener("online", handleOnline);

      if (isHidden()) return;
      emit({ type: "sync", reason: "reconnect" });
      schedule();
    },
    stop() {
      if (!started) return;
      started = false;
      clearTimer();
      doc?.removeEventListener("visibilitychange", handleVisibilityChange);
      win?.removeEventListener("focus", handleFocus);
      win?.removeEventListener("blur", handleBlur);
      win?.removeEventListener("online", handleOnline);
    },
    subscribe(listener) {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
  };
}
