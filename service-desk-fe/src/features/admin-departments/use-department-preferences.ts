"use client";

import * as React from "react";
import type { DepartmentPreferences } from "./model";
import {
  DEPARTMENT_CODES_STORAGE_KEY,
  DEPARTMENT_STATUSES_STORAGE_KEY,
  EMPTY_DEPARTMENT_PREFERENCES,
  readDepartmentPreferences,
  writeDepartmentPreferences,
} from "./storage";

let cachedPreferences: DepartmentPreferences | null = null;
let cachedCodesRaw: string | null = null;
let cachedStatusesRaw: string | null = null;
const listeners = new Set<() => void>();

function readRaw(key: string): string | null {
  if (typeof window === "undefined") return null;
  try {
    return window.localStorage.getItem(key);
  } catch {
    return null;
  }
}

/**
 * Cached snapshot that still notices external changes (another tab, tests, or
 * direct localStorage writes) by comparing the raw stored strings first.
 */
function getSnapshot(): DepartmentPreferences {
  const codesRaw = readRaw(DEPARTMENT_CODES_STORAGE_KEY);
  const statusesRaw = readRaw(DEPARTMENT_STATUSES_STORAGE_KEY);
  if (
    cachedPreferences === null ||
    codesRaw !== cachedCodesRaw ||
    statusesRaw !== cachedStatusesRaw
  ) {
    cachedPreferences = readDepartmentPreferences();
    cachedCodesRaw = codesRaw;
    cachedStatusesRaw = statusesRaw;
  }
  return cachedPreferences;
}

function getServerSnapshot(): DepartmentPreferences {
  return EMPTY_DEPARTMENT_PREFERENCES;
}

function emit(): void {
  for (const listener of [...listeners]) listener();
}

function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  if (typeof window === "undefined") {
    return () => {
      listeners.delete(listener);
    };
  }
  const onStorage = (event: StorageEvent) => {
    if (
      event.key === null ||
      event.key === DEPARTMENT_CODES_STORAGE_KEY ||
      event.key === DEPARTMENT_STATUSES_STORAGE_KEY
    ) {
      listener();
    }
  };
  window.addEventListener("storage", onStorage);
  return () => {
    listeners.delete(listener);
    window.removeEventListener("storage", onStorage);
  };
}

function savePreferences(next: DepartmentPreferences): boolean {
  if (!writeDepartmentPreferences(next)) return false;
  cachedPreferences = null;
  emit();
  return true;
}

/**
 * Hydration-safe browser-local department overrides. The server snapshot is
 * empty, then the browser snapshot is read after hydration without mismatch.
 * All hook instances share one store so saves propagate immediately.
 */
export function useDepartmentPreferences() {
  const preferences = React.useSyncExternalStore(
    subscribe,
    getSnapshot,
    getServerSnapshot,
  );

  return {
    preferences,
    savePreferences,
    ready: preferences !== EMPTY_DEPARTMENT_PREFERENCES,
  };
}
