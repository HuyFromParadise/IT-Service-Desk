"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { LogOut } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { SESSION_COOKIES } from "@/lib/session";
import { defaultRouteFor, toAppRoles } from "@/lib/permissions";
import { useAuthStore } from "@/stores/auth-store";
import { logout } from "../api";

/**
 * Minimal Day 3 session bar. Day 4 replaces it with the full app shell
 * (sidebar, header, notifications) while keeping the same store contract.
 */
export function SessionControls() {
  const router = useRouter();
  const user = useAuthStore((state) => state.user);
  const activeRole = useAuthStore((state) => state.activeRole);
  const switchRole = useAuthStore((state) => state.switchRole);
  const [pending, setPending] = React.useState(false);

  if (!user || !activeRole) {
    return (
      <span className="text-sm text-muted-foreground">Loading session…</span>
    );
  }

  const roles = toAppRoles(user.roles);

  const onSwitch = (role: (typeof roles)[number]) => {
    if (!switchRole(role)) return;
    router.push(defaultRouteFor(role));
    router.refresh();
  };

  const onLogout = async () => {
    setPending(true);
    try {
      await logout();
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
    }
  };

  return (
    <div className="flex flex-wrap items-center gap-3">
      <span className="text-sm font-medium">{user.fullName}</span>
      {roles.length > 1 ? (
        <div
          className="flex items-center gap-1 rounded-lg border p-1"
          role="group"
          aria-label="Active role"
        >
          {roles.map((role) => (
            <Button
              key={role}
              type="button"
              size="sm"
              variant={role === activeRole ? "default" : "ghost"}
              aria-pressed={role === activeRole}
              onClick={() => onSwitch(role)}
            >
              {role}
            </Button>
          ))}
        </div>
      ) : (
        <span className="rounded-md bg-muted px-2 py-1 text-xs font-medium text-muted-foreground">
          {activeRole}
        </span>
      )}
      <Button
        type="button"
        size="sm"
        variant="outline"
        onClick={onLogout}
        disabled={pending}
      >
        <LogOut className="size-4" aria-hidden="true" />
        {pending ? "Signing out…" : "Sign out"}
      </Button>
    </div>
  );
}
