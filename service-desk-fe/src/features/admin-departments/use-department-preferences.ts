"use client";

import * as React from "react";
import type { DepartmentPreferences } from "./model";
import {
  EMPTY_DEPARTMENT_PREFERENCES,
  readDepartmentPreferences,
  writeDepartmentPreferences,
} from "./storage";

/**
 * Hydration-safe browser-local department overrides. The server snapshot is
 * empty, then the browser snapshot is read after hydration without mismatch.
 */
export function useDepartmentPreferences() {
  const cacheRef = React.useRef<DepartmentPreferences | null>(null);
  const [, forceRender] = React.useReducer((count: number) => count + 1, 0);

  const subscribe = React.useCallback(() => () => {}, []);
  const getSnapshot = React.useCallback(() => {
    if (cacheRef.current === null) {
      cacheRef.current = readDepartmentPreferences();
    }
    return cacheRef.current;
  }, []);
  const getServerSnapshot = React.useCallback(
    () => EMPTY_DEPARTMENT_PREFERENCES,
    [],
  );

  const preferences = React.useSyncExternalStore(
    subscribe,
    getSnapshot,
    getServerSnapshot,
  );

  const savePreferences = React.useCallback(
    (next: DepartmentPreferences): boolean => {
      if (!writeDepartmentPreferences(next)) return false;
      cacheRef.current = next;
      forceRender();
      return true;
    },
    [],
  );

  return {
    preferences,
    savePreferences,
    ready: preferences !== EMPTY_DEPARTMENT_PREFERENCES,
  };
}
