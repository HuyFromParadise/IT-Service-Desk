"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { logout as logoutRequest } from "@/features/auth/api";
import { SESSION_COOKIES } from "@/lib/session";
import { useAuthStore } from "@/stores/auth-store";

/**
 * Shared logout handler for the sidebar and profile menu. Clears local state
 * even if the backend logout call fails so the user is never stuck signed in.
 */
export function useLogout() {
  const router = useRouter();
  const [pending, setPending] = React.useState(false);
  const inFlight = React.useRef<Promise<void> | null>(null);

  const logout = React.useCallback((): Promise<void> => {
    if (inFlight.current) return inFlight.current;
    setPending(true);

    const run = (async () => {
      try {
        await logoutRequest();
      } catch {
        // Cookies may already be invalid; local state is cleared regardless.
      } finally {
        if (typeof document !== "undefined") {
          document.cookie = `${SESSION_COOKIES.activeRole}=; path=/; max-age=0`;
        }
        useAuthStore.getState().clear();
        toast.success("Signed out");
        router.replace("/login");
        router.refresh();
        setPending(false);
        inFlight.current = null;
      }
    })();

    inFlight.current = run;
    return run;
  }, [router]);

  return { logout, pending };
}
