"use client";

import * as React from "react";

const REFRESH_INTERVAL_MS = 60_000;

/**
 * Live timestamp for SLA/overdue rendering. It advances every minute while
 * mounted and also moves forward to the latest successful data-fetch time.
 */
export function useNow(dataUpdatedAt = 0): Date {
  const [nowMs, setNowMs] = React.useState(() => Date.now());

  React.useEffect(() => {
    const timer = window.setInterval(() => {
      setNowMs(Date.now());
    }, REFRESH_INTERVAL_MS);
    return () => window.clearInterval(timer);
  }, []);

  return React.useMemo(
    () => new Date(Math.max(nowMs, dataUpdatedAt)),
    [nowMs, dataUpdatedAt],
  );
}
