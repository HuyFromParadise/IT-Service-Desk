"use client";

import { Fragment } from "react";
import Link from "next/link";
import { usePathname, useSearchParams } from "next/navigation";
import {
  Bell,
  ChevronRight,
  KeyRound,
  LogOut,
  Menu,
  Search,
  Settings,
  UserCircle,
} from "lucide-react";
import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Input } from "@/components/ui/input";
import {
  canUseGlobalSearch,
  getBreadcrumbs,
  getProfileHref,
} from "@/constants/navigation";
import { useLogout } from "@/features/auth/hooks/use-logout";
import type { AppRole } from "@/lib/permissions";
import { cn } from "@/lib/utils";
import { useAuthStore } from "@/stores/auth-store";

interface HeaderProps {
  role: AppRole;
  onOpenSidebar?: () => void;
  unreadCount?: number;
  className?: string;
}

function initialsFor(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return "?";
  const first = parts[0]?.charAt(0) ?? "";
  const last = parts.length > 1 ? (parts[parts.length - 1]?.charAt(0) ?? "") : "";
  return `${first}${last}`.toUpperCase();
}

export function Header({
  role,
  onOpenSidebar,
  unreadCount = 0,
  className,
}: HeaderProps) {
  const pathname = usePathname();
  const rawSearch = useSearchParams().toString();
  const search = rawSearch ? `?${rawSearch}` : "";
  const user = useAuthStore((state) => state.user);
  const storeRole = useAuthStore((state) => state.activeRole);
  const { logout } = useLogout();

  const activeRole = storeRole ?? role;
  const breadcrumbs = getBreadcrumbs(role, pathname, search);
  const showSearch = canUseGlobalSearch(role);
  const displayName = user?.fullName ?? "Account";

  return (
    <header
      className={cn(
        "flex h-14 shrink-0 items-center gap-2 border-b bg-background px-3 sm:gap-3 sm:px-4",
        className,
      )}
    >
      {onOpenSidebar ? (
        <Button
          type="button"
          variant="ghost"
          size="icon-sm"
          aria-label="Open navigation"
          onClick={onOpenSidebar}
          className="lg:hidden"
        >
          <Menu aria-hidden="true" />
        </Button>
      ) : null}

      <nav aria-label="Breadcrumb" className="min-w-0 flex-1">
        <ol className="flex items-center gap-1 text-xs text-muted-foreground sm:gap-1.5 sm:text-sm">
          {breadcrumbs.map((crumb, index) => {
            const isLast = index === breadcrumbs.length - 1;
            return (
              <Fragment key={`${crumb.label}-${index}`}>
                {index > 0 ? (
                  <li aria-hidden="true" className="flex shrink-0 items-center">
                    <ChevronRight className="size-3.5" />
                  </li>
                ) : null}
                <li
                  className={cn(
                    "min-w-0",
                    isLast ? "block" : "hidden sm:block",
                    index === 0 && !isLast && "hidden sm:block",
                  )}
                >
                  {crumb.href && !isLast ? (
                    <Link
                      href={crumb.href}
                      className="underline-offset-4 hover:text-foreground hover:underline"
                    >
                      {crumb.label}
                    </Link>
                  ) : (
                    <span
                      aria-current={isLast ? "page" : undefined}
                      className={cn(
                        "block truncate",
                        isLast && "font-medium text-foreground",
                      )}
                    >
                      {crumb.label}
                    </span>
                  )}
                </li>
              </Fragment>
            );
          })}
        </ol>
      </nav>

      {showSearch ? (
        <div className="relative hidden w-48 md:block lg:w-64">
          <Search
            className="pointer-events-none absolute top-1/2 left-2.5 size-4 -translate-y-1/2 text-muted-foreground"
            aria-hidden="true"
          />
          <Input
            type="search"
            aria-label="Global search"
            placeholder="Search tickets, users…"
            className="pl-8"
          />
        </div>
      ) : null}

      <Link
        href="/notifications"
        aria-label={
          unreadCount > 0
            ? `Notifications, ${unreadCount} unread`
            : "Notifications"
        }
        className="relative inline-flex size-8 shrink-0 items-center justify-center rounded-lg text-muted-foreground outline-none transition-colors hover:bg-muted hover:text-foreground focus-visible:ring-3 focus-visible:ring-ring/50"
      >
        <Bell className="size-4" aria-hidden="true" />
        {unreadCount > 0 ? (
          <span
            aria-hidden="true"
            data-testid="notification-count"
            className="absolute -top-0.5 -right-0.5 flex min-w-4 items-center justify-center rounded-full bg-destructive px-1 text-[0.65rem] leading-4 font-semibold text-white"
          >
            {unreadCount > 99 ? "99+" : unreadCount}
          </span>
        ) : null}
      </Link>

      <DropdownMenu>
        <DropdownMenuTrigger
          render={
            <Button
              type="button"
              variant="ghost"
              aria-label={`Account menu for ${displayName}`}
              className="h-9 max-w-48 shrink-0 gap-2 px-1.5 sm:px-2"
            />
          }
        >
          <Avatar size="sm" aria-hidden="true">
            <AvatarFallback>{initialsFor(displayName)}</AvatarFallback>
          </Avatar>
          <span className="hidden min-w-0 flex-col items-start sm:flex">
            <span className="max-w-32 truncate text-sm leading-tight font-medium">
              {displayName}
            </span>
            <span className="text-[0.65rem] leading-tight font-semibold tracking-wide text-muted-foreground">
              {activeRole}
            </span>
          </span>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end" className="w-56">
          <DropdownMenuGroup>
            <DropdownMenuLabel>
              <span className="block truncate">{displayName}</span>
              {user?.email ? (
                <span className="block truncate font-normal">
                  {user.email}
                </span>
              ) : null}
            </DropdownMenuLabel>
          </DropdownMenuGroup>
          <DropdownMenuSeparator />
          <DropdownMenuGroup>
            <DropdownMenuItem render={<Link href={getProfileHref(role)} />}>
              <UserCircle aria-hidden="true" />
              My Profile
            </DropdownMenuItem>
            <DropdownMenuItem render={<Link href="/account/settings" />}>
              <Settings aria-hidden="true" />
              Account Settings
            </DropdownMenuItem>
            <DropdownMenuItem
              render={<Link href="/account/change-password" />}
            >
              <KeyRound aria-hidden="true" />
              Change Password
            </DropdownMenuItem>
          </DropdownMenuGroup>
          <DropdownMenuSeparator />
          <DropdownMenuItem variant="destructive" onClick={logout}>
            <LogOut aria-hidden="true" />
            Logout
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>
    </header>
  );
}
