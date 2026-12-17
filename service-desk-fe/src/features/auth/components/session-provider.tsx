"use client";

import * as React from "react";
import { useAuthStore } from "@/stores/auth-store";
import { getMe } from "../api";

/**
 * Hydrates the client auth store from `GET /api/auth/me` when a dashboard
 * layout mounts. Cookies stay httpOnly; the store only holds the profile.
 */
export function SessionProvider({
  children,
  initialRole,
}: {
  children: React.ReactNode;
  initialRole?: string | null;
}) {
  React.useEffect(() => {
    if (useAuthStore.getState().user) {
      useAuthStore.getState().setHydrated(true);
      return;
    }

    let cancelled = false;
    getMe()
      .then((user) => {
        if (!cancelled) useAuthStore.getState().setUser(user, initialRole);
      })
      .catch(() => {
        // Middleware/layout guard already handles unauthenticated visitors.
      })
      .finally(() => {
        if (!cancelled) useAuthStore.getState().setHydrated(true);
      });

    return () => {
      cancelled = true;
    };
  }, [initialRole]);

  return <>{children}</>;
}
