"use client";

import * as React from "react";
import Link from "next/link";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import {
  ChevronDown,
  LifeBuoy,
  LogOut,
  PanelLeftClose,
  PanelLeftOpen,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  findActiveGroup,
  getNavigationForRole,
  isNavLinkActive,
} from "@/constants/navigation";
import { useLogout } from "@/features/auth/hooks/use-logout";
import {
  defaultRouteFor,
  toAppRoles,
  type AppRole,
} from "@/lib/permissions";
import { cn } from "@/lib/utils";
import { useAuthStore } from "@/stores/auth-store";

interface SidebarProps {
  role: AppRole;
  collapsed?: boolean;
  onToggleCollapse?: () => void;
  onNavigate?: () => void;
  className?: string;
}

const LINK_BASE =
  "flex items-center gap-2 rounded-md px-2 py-2 text-sm outline-none transition-colors focus-visible:ring-3 focus-visible:ring-sidebar-ring/50";
const LINK_INACTIVE =
  "text-sidebar-foreground/75 hover:bg-sidebar-accent hover:text-sidebar-accent-foreground";
const LINK_ACTIVE =
  "bg-sidebar-accent font-medium text-sidebar-accent-foreground";

export function Sidebar({
  role,
  collapsed = false,
  onToggleCollapse,
  onNavigate,
  className,
}: SidebarProps) {
  const pathname = usePathname();
  const rawSearch = useSearchParams().toString();
  const search = rawSearch ? `?${rawSearch}` : "";
  const router = useRouter();
  const user = useAuthStore((state) => state.user);
  const storeRole = useAuthStore((state) => state.activeRole);
  const switchRole = useAuthStore((state) => state.switchRole);
  const { logout, pending: logoutPending } = useLogout();

  const activeRole = storeRole ?? role;
  const groups = getNavigationForRole(role);
  const activeGroup = findActiveGroup(role, pathname, search);
  const activeGroupLabel = activeGroup?.label ?? null;

  const [openGroups, setOpenGroups] = React.useState<Set<string>>(
    () => new Set(activeGroupLabel ? [activeGroupLabel] : []),
  );
  const [previousActiveGroup, setPreviousActiveGroup] =
    React.useState(activeGroupLabel);

  // Auto-open the active group when navigating without an effect-driven
  // cascading render (React's "adjust state during render" pattern).
  if (activeGroupLabel !== previousActiveGroup) {
    setPreviousActiveGroup(activeGroupLabel);
    if (activeGroupLabel && !openGroups.has(activeGroupLabel)) {
      setOpenGroups(new Set(openGroups).add(activeGroupLabel));
    }
  }

  const toggleGroup = (label: string) => {
    setOpenGroups((previous) => {
      const next = new Set(previous);
      if (next.has(label)) next.delete(label);
      else next.add(label);
      return next;
    });
  };

  const roles = user ? toAppRoles(user.roles) : [];

  const onSwitchRole = (nextRole: AppRole) => {
    if (!switchRole(nextRole)) return;
    onNavigate?.();
    router.push(defaultRouteFor(nextRole));
    router.refresh();
  };

  return (
    <aside
      data-collapsed={collapsed ? "true" : "false"}
      aria-label="Sidebar navigation"
      className={cn(
        "flex h-full shrink-0 flex-col border-r bg-sidebar text-sidebar-foreground",
        collapsed ? "w-16" : "w-64",
        className,
      )}
    >
      <div
        className={cn(
          "flex h-14 shrink-0 items-center border-b px-3",
          collapsed ? "justify-center" : "justify-between gap-2",
        )}
      >
        {collapsed ? null : (
          <Link
            href={defaultRouteFor(role)}
            onClick={onNavigate}
            className="flex min-w-0 items-center gap-2 rounded-md text-sm font-semibold outline-none focus-visible:ring-3 focus-visible:ring-sidebar-ring/50"
          >
            <LifeBuoy className="size-5 shrink-0" aria-hidden="true" />
            <span className="truncate">IT Service Desk</span>
          </Link>
        )}
        {onToggleCollapse ? (
          <Button
            type="button"
            variant="ghost"
            size="icon-sm"
            aria-label={collapsed ? "Expand sidebar" : "Collapse sidebar"}
            onClick={onToggleCollapse}
            className="shrink-0"
          >
            {collapsed ? (
              <PanelLeftOpen aria-hidden="true" />
            ) : (
              <PanelLeftClose aria-hidden="true" />
            )}
          </Button>
        ) : null}
      </div>

      <nav
        aria-label={`${role} navigation`}
        className="flex-1 overflow-y-auto px-2 py-3"
      >
        <ul className="space-y-1">
          {groups.map((group) => {
            const Icon = group.icon;
            const singleItem = group.items.length === 1 ? group.items[0] : null;
            const groupIsActive = activeGroup?.label === group.label;

            if (singleItem) {
              const active = isNavLinkActive(
                singleItem.href,
                pathname,
                search,
              );
              return (
                <li key={group.label}>
                  <Link
                    href={singleItem.href}
                    onClick={onNavigate}
                    aria-label={collapsed ? group.label : undefined}
                    title={collapsed ? group.label : undefined}
                    aria-current={active ? "page" : undefined}
                    className={cn(
                      LINK_BASE,
                      active ? LINK_ACTIVE : LINK_INACTIVE,
                      collapsed && "justify-center px-0 py-2.5",
                    )}
                  >
                    <Icon className="size-4 shrink-0" aria-hidden="true" />
                    {collapsed ? null : (
                      <span className="truncate">{group.label}</span>
                    )}
                  </Link>
                </li>
              );
            }

            if (collapsed) {
              return (
                <li key={group.label}>
                  <button
                    type="button"
                    aria-label={group.label}
                    title={group.label}
                    onClick={onToggleCollapse}
                    className={cn(
                      LINK_BASE,
                      "w-full justify-center px-0 py-2.5",
                      groupIsActive ? LINK_ACTIVE : LINK_INACTIVE,
                    )}
                  >
                    <Icon className="size-4 shrink-0" aria-hidden="true" />
                  </button>
                </li>
              );
            }

            const isOpen = openGroups.has(group.label);
            const listId = `sidebar-group-${group.label
              .toLowerCase()
              .replace(/[^a-z0-9]+/g, "-")}`;

            return (
              <li key={group.label}>
                <button
                  type="button"
                  aria-expanded={isOpen}
                  aria-controls={listId}
                  onClick={() => toggleGroup(group.label)}
                  className={cn(
                    LINK_BASE,
                    "w-full",
                    groupIsActive
                      ? "bg-sidebar-accent/60 font-medium text-sidebar-accent-foreground"
                      : LINK_INACTIVE,
                  )}
                >
                  <Icon className="size-4 shrink-0" aria-hidden="true" />
                  <span className="flex-1 truncate text-left">
                    {group.label}
                  </span>
                  <ChevronDown
                    className={cn(
                      "size-3.5 shrink-0 transition-transform",
                      isOpen && "rotate-180",
                    )}
                    aria-hidden="true"
                  />
                </button>
                {isOpen ? (
                  <ul
                    id={listId}
                    className="mt-1 ml-4 space-y-0.5 border-l pl-2"
                  >
                    {group.items.map((item) => {
                      const active = isNavLinkActive(
                        item.href,
                        pathname,
                        search,
                      );
                      return (
                        <li key={item.href}>
                          <Link
                            href={item.href}
                            onClick={onNavigate}
                            aria-current={active ? "page" : undefined}
                            className={cn(
                              LINK_BASE,
                              "py-1.5",
                              active ? LINK_ACTIVE : LINK_INACTIVE,
                            )}
                          >
                            <span className="truncate">{item.label}</span>
                          </Link>
                        </li>
                      );
                    })}
                  </ul>
                ) : null}
              </li>
            );
          })}
        </ul>
      </nav>

      <div className="shrink-0 border-t p-3">
        {collapsed ? (
          <div className="flex flex-col items-center gap-2">
            <span
              title={activeRole}
              className="rounded-md bg-muted px-1.5 py-0.5 text-[0.6rem] font-semibold tracking-wide text-muted-foreground"
            >
              {activeRole.slice(0, 1)}
            </span>
            <Button
              type="button"
              variant="ghost"
              size="icon-sm"
              aria-label="Logout"
              onClick={logout}
              disabled={logoutPending}
            >
              <LogOut aria-hidden="true" />
            </Button>
          </div>
        ) : (
          <div className="space-y-2">
            <div className="flex items-center justify-between gap-2">
              <div className="min-w-0">
                <p className="truncate text-sm font-medium">
                  {user?.fullName ?? "Loading session…"}
                </p>
                {user?.email ? (
                  <p className="truncate text-xs text-muted-foreground">
                    {user.email}
                  </p>
                ) : null}
              </div>
              <span className="shrink-0 rounded-md bg-muted px-2 py-0.5 text-[0.65rem] font-semibold tracking-wide text-muted-foreground">
                {activeRole}
              </span>
            </div>

            {roles.length > 1 ? (
              <div
                role="group"
                aria-label="Switch active role"
                className="flex flex-wrap items-center gap-1 rounded-lg border p-1"
              >
                {roles.map((item) => (
                  <Button
                    key={item}
                    type="button"
                    size="xs"
                    variant={item === activeRole ? "default" : "ghost"}
                    aria-pressed={item === activeRole}
                    onClick={() => onSwitchRole(item)}
                  >
                    {item}
                  </Button>
                ))}
              </div>
            ) : null}

            <Button
              type="button"
              variant="outline"
              size="sm"
              className="w-full justify-start gap-2"
              onClick={logout}
              disabled={logoutPending}
            >
              <LogOut className="size-4" aria-hidden="true" />
              {logoutPending ? "Logging out…" : "Logout"}
            </Button>
          </div>
        )}
      </div>
    </aside>
  );
}
