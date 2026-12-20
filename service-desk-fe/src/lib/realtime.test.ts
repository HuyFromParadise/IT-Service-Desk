import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  REALTIME_BACKGROUND_INTERVAL_MS,
  REALTIME_VISIBLE_INTERVAL_MS,
  createPollingRealtime,
  type RealtimeEvent,
} from "./realtime";

let visibility: DocumentVisibilityState = "visible";
let focused = true;

function setVisibility(state: DocumentVisibilityState) {
  visibility = state;
  document.dispatchEvent(new Event("visibilitychange"));
}

describe("createPollingRealtime", () => {
  beforeEach(() => {
    vi.useFakeTimers();
    visibility = "visible";
    focused = true;
    Object.defineProperty(document, "visibilityState", {
      configurable: true,
      get: () => visibility,
    });
    vi.spyOn(document, "hasFocus").mockImplementation(() => focused);
  });

  afterEach(() => {
    vi.useRealTimers();
    vi.restoreAllMocks();
    Reflect.deleteProperty(document, "visibilityState");
  });

  it("syncs on start and polls every 10 seconds while visible and focused", () => {
    const events: RealtimeEvent[] = [];
    const client = createPollingRealtime();
    const unsubscribe = client.subscribe((event) => events.push(event));

    client.start();
    expect(events).toEqual([{ type: "sync", reason: "reconnect" }]);

    vi.advanceTimersByTime(REALTIME_VISIBLE_INTERVAL_MS - 1);
    expect(events).toHaveLength(1);

    vi.advanceTimersByTime(1);
    expect(events).toHaveLength(2);
    expect(events[1]).toEqual({ type: "sync", reason: "poll" });

    client.stop();
    unsubscribe();
  });

  it("uses a 30 second interval when the window is not focused but still visible", () => {
    const events: RealtimeEvent[] = [];
    focused = false;
    const client = createPollingRealtime();
    client.subscribe((event) => events.push(event));
    client.start();

    vi.advanceTimersByTime(REALTIME_VISIBLE_INTERVAL_MS);
    expect(events).toHaveLength(1);

    vi.advanceTimersByTime(
      REALTIME_BACKGROUND_INTERVAL_MS - REALTIME_VISIBLE_INTERVAL_MS,
    );
    expect(events).toHaveLength(2);
    expect(events[1]).toEqual({ type: "sync", reason: "poll" });

    client.stop();
  });

  it("pauses while hidden and resumes immediately when visible again", () => {
    const events: RealtimeEvent[] = [];
    const client = createPollingRealtime();
    client.subscribe((event) => events.push(event));
    client.start();
    expect(events).toHaveLength(1);

    setVisibility("hidden");
    vi.advanceTimersByTime(90_000);
    expect(events).toHaveLength(1);

    setVisibility("visible");
    expect(events).toHaveLength(2);
    expect(events[1]).toEqual({ type: "sync", reason: "resume" });

    vi.advanceTimersByTime(REALTIME_VISIBLE_INTERVAL_MS);
    expect(events).toHaveLength(3);
    expect(events[2]).toEqual({ type: "sync", reason: "poll" });

    client.stop();
  });

  it("does not start polling while the document is initially hidden", () => {
    visibility = "hidden";
    const events: RealtimeEvent[] = [];
    const client = createPollingRealtime();
    client.subscribe((event) => events.push(event));
    client.start();

    vi.advanceTimersByTime(90_000);
    expect(events).toHaveLength(0);

    setVisibility("visible");
    expect(events).toEqual([{ type: "sync", reason: "resume" }]);

    client.stop();
  });

  it("switches to the background interval on blur and resumes on focus", () => {
    const events: RealtimeEvent[] = [];
    const client = createPollingRealtime();
    client.subscribe((event) => events.push(event));
    client.start();

    focused = false;
    window.dispatchEvent(new Event("blur"));
    vi.advanceTimersByTime(REALTIME_VISIBLE_INTERVAL_MS);
    expect(events).toHaveLength(1);

    vi.advanceTimersByTime(
      REALTIME_BACKGROUND_INTERVAL_MS - REALTIME_VISIBLE_INTERVAL_MS,
    );
    expect(events).toHaveLength(2);
    expect(events[1]).toEqual({ type: "sync", reason: "poll" });

    focused = true;
    window.dispatchEvent(new Event("focus"));
    expect(events).toHaveLength(3);
    expect(events[2]).toEqual({ type: "sync", reason: "resume" });

    client.stop();
  });

  it("syncs immediately on reconnect and restarts the poll timer", () => {
    const events: RealtimeEvent[] = [];
    const client = createPollingRealtime();
    client.subscribe((event) => events.push(event));
    client.start();

    vi.advanceTimersByTime(5_000);
    window.dispatchEvent(new Event("online"));
    expect(events).toEqual([
      { type: "sync", reason: "reconnect" },
      { type: "sync", reason: "reconnect" },
    ]);

    vi.advanceTimersByTime(5_000);
    expect(events).toHaveLength(2);

    vi.advanceTimersByTime(REALTIME_VISIBLE_INTERVAL_MS - 5_000);
    expect(events).toHaveLength(3);
    expect(events[2]).toEqual({ type: "sync", reason: "poll" });

    client.stop();
  });

  it("ignores online and focus while hidden", () => {
    const events: RealtimeEvent[] = [];
    const client = createPollingRealtime();
    client.subscribe((event) => events.push(event));
    client.start();

    setVisibility("hidden");
    window.dispatchEvent(new Event("online"));
    window.dispatchEvent(new Event("focus"));
    vi.advanceTimersByTime(60_000);
    expect(events).toHaveLength(1);

    setVisibility("visible");
    expect(events).toHaveLength(2);
    expect(events[1]).toEqual({ type: "sync", reason: "resume" });

    client.stop();
  });

  it("coalesces visibility and focus resume events fired together", () => {
    const events: RealtimeEvent[] = [];
    const client = createPollingRealtime();
    client.subscribe((event) => events.push(event));
    client.start();

    setVisibility("hidden");
    vi.advanceTimersByTime(30_000);
    setVisibility("visible");
    window.dispatchEvent(new Event("focus"));

    expect(events).toEqual([
      { type: "sync", reason: "reconnect" },
      { type: "sync", reason: "resume" },
    ]);

    client.stop();
  });

  it("stops timers and removes listeners after stop", () => {
    const events: RealtimeEvent[] = [];
    const client = createPollingRealtime();
    client.subscribe((event) => events.push(event));
    client.start();

    client.stop();
    const count = events.length;
    vi.advanceTimersByTime(120_000);
    window.dispatchEvent(new Event("online"));
    window.dispatchEvent(new Event("focus"));
    expect(events).toHaveLength(count);
  });
});
