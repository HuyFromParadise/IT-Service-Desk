import { act, renderHook } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { useNow } from "./use-now";

describe("useNow", () => {
  beforeEach(() => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date("2026-12-18T12:00:00.000Z"));
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it("advances every minute and uses the latest successful fetch time", () => {
    const { result, rerender, unmount } = renderHook(
      ({ dataUpdatedAt }) => useNow(dataUpdatedAt),
      { initialProps: { dataUpdatedAt: 0 } },
    );

    expect(result.current.toISOString()).toBe("2026-12-18T12:00:00.000Z");

    act(() => {
      vi.advanceTimersByTime(60_000);
    });
    expect(result.current.toISOString()).toBe("2026-12-18T12:01:00.000Z");

    const fetchTime = Date.parse("2026-12-18T12:02:00.000Z");
    rerender({ dataUpdatedAt: fetchTime });
    expect(result.current.toISOString()).toBe("2026-12-18T12:02:00.000Z");

    unmount();
    expect(vi.getTimerCount()).toBe(0);
  });
});
