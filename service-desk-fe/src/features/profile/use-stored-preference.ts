"use client";

import { useCallback, useSyncExternalStore } from "react";
import {
  readLocalPreference,
  subscribeToLocalPreferences,
  writeLocalPreference,
} from "./local-preferences";

/**
 * Hydration-safe local preference string. During SSR/hydration the fallback
 * is used, then the browser value is read after hydration without mismatch.
 */
export function useStoredPreference(
  key: string,
  fallback: string,
): readonly [string, (value: string | null) => void] {
  const value = useSyncExternalStore(
    subscribeToLocalPreferences,
    () => readLocalPreference(key) ?? fallback,
    () => fallback,
  );

  const setValue = useCallback(
    (next: string | null) => writeLocalPreference(key, next),
    [key],
  );

  return [value, setValue] as const;
}
