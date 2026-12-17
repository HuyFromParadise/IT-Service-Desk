"use client";

import { create } from "zustand";
import { primaryRole, resolveActiveRole, toAppRoles, type AppRole } from "@/lib/permissions";
import { SESSION_COOKIES } from "@/lib/session";
import type { UserResponse } from "@/types/api";

const ACTIVE_ROLE_MAX_AGE_SECONDS = 60 * 60 * 24 * 30;

function persistActiveRole(role: AppRole): void {
  if (typeof document === "undefined") return;
  document.cookie = `${SESSION_COOKIES.activeRole}=${role}; path=/; max-age=${ACTIVE_ROLE_MAX_AGE_SECONDS}; samesite=lax`;
}

interface AuthState {
  user: UserResponse | null;
  activeRole: AppRole | null;
  hydrated: boolean;
  setUser: (user: UserResponse | null) => void;
  setHydrated: (hydrated: boolean) => void;
  /** Switch the UI area for multi-role users; returns false if not permitted. */
  switchRole: (role: AppRole) => boolean;
  clear: () => void;
}

export const useAuthStore = create<AuthState>((set, get) => ({
  user: null,
  activeRole: null,
  hydrated: false,

  setUser: (user) =>
    set({
      user,
      activeRole: user ? primaryRole(user.roles) : null,
    }),

  setHydrated: (hydrated) => set({ hydrated }),

  switchRole: (role) => {
    const { user } = get();
    if (!user || !toAppRoles(user.roles).includes(role)) return false;
    persistActiveRole(role);
    set({ activeRole: resolveActiveRole(user.roles, role) });
    return true;
  },

  clear: () => set({ user: null, activeRole: null }),
}));
