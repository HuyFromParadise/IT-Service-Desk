import {
  BarChart3,
  Bell,
  Building2,
  ClipboardList,
  Clock,
  LayoutDashboard,
  ScrollText,
  Settings,
  ShieldCheck,
  Tags,
  Ticket,
  UserCircle,
  Users,
  type LucideIcon,
} from "lucide-react";
import { defaultRouteFor, type AppRole } from "@/lib/permissions";

export interface NavLink {
  label: string;
  href: string;
}

export interface NavGroup {
  label: string;
  icon: LucideIcon;
  items: NavLink[];
}

export interface BreadcrumbItem {
  label: string;
  href?: string;
}

const NAVIGATION: Record<AppRole, NavGroup[]> = {
  ADMIN: [
    {
      label: "Dashboard",
      icon: LayoutDashboard,
      items: [{ label: "Overview", href: "/admin/dashboard" }],
    },
    {
      label: "User Management",
      icon: Users,
      items: [
        { label: "All Users", href: "/admin/users" },
        { label: "Create User", href: "/admin/users/new" },
      ],
    },
    {
      label: "Role Management",
      icon: ShieldCheck,
      items: [
        { label: "Roles", href: "/admin/roles" },
        { label: "Permissions", href: "/admin/permissions" },
      ],
    },
    {
      label: "Departments",
      icon: Building2,
      items: [
        { label: "Department List", href: "/admin/departments" },
        { label: "Create Department", href: "/admin/departments/new" },
      ],
    },
    {
      label: "Ticket Management",
      icon: Ticket,
      items: [{ label: "All Tickets", href: "/admin/tickets" }],
    },
    {
      label: "Ticket Categories",
      icon: Tags,
      items: [{ label: "Category List", href: "/admin/categories" }],
    },
    {
      label: "SLA Management",
      icon: Clock,
      items: [
        { label: "SLA Policies", href: "/admin/sla" },
        { label: "SLA Performance", href: "/admin/sla/performance" },
      ],
    },
    {
      label: "Notifications",
      icon: Bell,
      items: [{ label: "Notification Center", href: "/notifications" }],
    },
    {
      label: "Audit Logs",
      icon: ScrollText,
      items: [{ label: "Activity Logs", href: "/admin/audit-logs" }],
    },
    {
      label: "Settings",
      icon: Settings,
      items: [
        { label: "General Settings", href: "/admin/settings" },
        { label: "Account Settings", href: "/account/settings" },
      ],
    },
  ],
  MANAGER: [
    {
      label: "Dashboard",
      icon: LayoutDashboard,
      items: [{ label: "Department Overview", href: "/manager/dashboard" }],
    },
    {
      label: "Ticket Management",
      icon: Ticket,
      items: [
        { label: "All Tickets", href: "/manager/tickets" },
        { label: "Unassigned Tickets", href: "/manager/tickets/unassigned" },
        { label: "Overdue Tickets", href: "/manager/tickets/overdue" },
      ],
    },
    {
      label: "Assignment Management",
      icon: ClipboardList,
      items: [
        { label: "Assign Tickets", href: "/manager/assignments" },
        { label: "Assignment History", href: "/manager/assignments/history" },
      ],
    },
    {
      label: "Agent Management",
      icon: Users,
      items: [
        { label: "Agent List", href: "/manager/agents" },
        { label: "Agent Workload", href: "/manager/workload" },
      ],
    },
    {
      label: "SLA Monitoring",
      icon: Clock,
      items: [
        { label: "SLA Overview", href: "/manager/sla" },
        { label: "Breached Tickets", href: "/manager/sla/breached" },
      ],
    },
    {
      label: "Reports",
      icon: BarChart3,
      items: [{ label: "Department Reports", href: "/manager/reports" }],
    },
    {
      label: "Notifications",
      icon: Bell,
      items: [{ label: "Notification Center", href: "/notifications" }],
    },
    {
      label: "Profile",
      icon: UserCircle,
      items: [
        { label: "My Profile", href: "/manager/profile" },
        { label: "Settings", href: "/account/settings" },
      ],
    },
  ],
  AGENT: [
    {
      label: "Dashboard",
      icon: LayoutDashboard,
      items: [{ label: "My Overview", href: "/agent/dashboard" }],
    },
    {
      label: "My Tickets",
      icon: Ticket,
      items: [
        { label: "All Assigned", href: "/agent/my-tickets" },
        { label: "New", href: "/agent/my-tickets?status=NEW" },
        {
          label: "In Progress",
          href: "/agent/my-tickets?status=IN_PROGRESS",
        },
      ],
    },
    {
      label: "Ticket Queue",
      icon: ClipboardList,
      items: [
        {
          label: "Waiting for Employee",
          href: "/agent/queue?status=WAITING_FOR_EMPLOYEE",
        },
        { label: "Reopened", href: "/agent/queue?status=REOPENED" },
      ],
    },
    {
      label: "Notifications",
      icon: Bell,
      items: [{ label: "Notification Center", href: "/notifications" }],
    },
    {
      label: "Profile",
      icon: UserCircle,
      items: [
        { label: "My Profile", href: "/agent/profile" },
        { label: "Settings", href: "/account/settings" },
      ],
    },
  ],
  EMPLOYEE: [
    {
      label: "Dashboard",
      icon: LayoutDashboard,
      items: [{ label: "My Overview", href: "/employee/dashboard" }],
    },
    {
      label: "My Requests",
      icon: Ticket,
      items: [
        { label: "All Requests", href: "/employee/my-requests" },
        { label: "Open", href: "/employee/my-requests?status=OPEN" },
        {
          label: "In Progress",
          href: "/employee/my-requests?status=IN_PROGRESS",
        },
        { label: "Resolved", href: "/employee/my-requests?status=RESOLVED" },
      ],
    },
    {
      label: "Create Ticket",
      icon: ClipboardList,
      items: [
        { label: "New Support Request", href: "/employee/create-ticket" },
      ],
    },
    {
      label: "Notifications",
      icon: Bell,
      items: [{ label: "Notification Center", href: "/notifications" }],
    },
    {
      label: "Profile",
      icon: UserCircle,
      items: [
        { label: "My Profile", href: "/employee/profile" },
        { label: "Settings", href: "/account/settings" },
      ],
    },
  ],
};

const PROFILE_ROUTE: Record<AppRole, string> = {
  ADMIN: "/admin/profile",
  MANAGER: "/manager/profile",
  AGENT: "/agent/profile",
  EMPLOYEE: "/employee/profile",
};

const SHARED_ROUTE_LABELS: Record<string, string> = {
  "/account/settings": "Account Settings",
  "/account/change-password": "Change Password",
};

function normalizePathname(pathname: string): string {
  if (pathname.length > 1 && pathname.endsWith("/")) {
    return pathname.slice(0, -1);
  }
  return pathname;
}

/** Whether a nav link points at the current URL (query-aware). */
export function isNavLinkActive(
  href: string,
  pathname: string,
  search: string,
): boolean {
  const [hrefPath, hrefQuery = ""] = href.split("?");
  if (normalizePathname(hrefPath) !== normalizePathname(pathname)) return false;

  const expected = new URLSearchParams(hrefQuery);
  const current = new URLSearchParams(search);
  if ([...expected.keys()].length === 0) {
    return [...current.keys()].length === 0;
  }
  for (const [key, value] of expected) {
    if (current.get(key) !== value) return false;
  }
  return true;
}

export function getNavigationForRole(role: AppRole): NavGroup[] {
  return NAVIGATION[role];
}

export function navPathsForRole(role: AppRole): string[] {
  const paths = NAVIGATION[role].flatMap((group) =>
    group.items.map((item) => normalizePathname(item.href.split("?")[0])),
  );
  return [...new Set(paths)];
}

function findNavTrail(
  role: AppRole,
  pathname: string,
  search: string,
): { group: NavGroup; item: NavLink | null } | null {
  const groups = NAVIGATION[role];

  for (const group of groups) {
    for (const item of group.items) {
      if (isNavLinkActive(item.href, pathname, search)) {
        return { group, item };
      }
    }
  }

  // Fallback for filter query strings that are not part of the nav (e.g. ?page=2).
  const normalizedPathname = normalizePathname(pathname);
  for (const group of groups) {
    const pathMatches = group.items.some(
      (item) =>
        normalizePathname(item.href.split("?")[0]) === normalizedPathname,
    );
    if (!pathMatches) continue;

    const plainItem = group.items.find((item) => !item.href.includes("?"));
    return { group, item: plainItem ?? null };
  }

  return null;
}

export function findActiveGroup(
  role: AppRole,
  pathname: string,
  search: string,
): NavGroup | null {
  return findNavTrail(role, pathname, search)?.group ?? null;
}

function humanizeSegment(pathname: string): string {
  const segment = normalizePathname(pathname).split("/").filter(Boolean).pop();
  if (!segment) return "Page";
  return segment
    .split("-")
    .map((part) => part.charAt(0).toUpperCase() + part.slice(1))
    .join(" ");
}

export function getBreadcrumbs(
  role: AppRole,
  pathname: string,
  search = "",
): BreadcrumbItem[] {
  const home = defaultRouteFor(role);
  const normalized = normalizePathname(pathname);

  if (normalized === home) {
    return [{ label: "Dashboard" }];
  }

  const trail = findNavTrail(role, pathname, search);
  if (trail) {
    const { group, item } = trail;
    if (group.items.length === 1 || !item) {
      return [{ label: "Dashboard", href: home }, { label: group.label }];
    }
    return [
      { label: "Dashboard", href: home },
      { label: group.label },
      { label: item.label },
    ];
  }

  return [
    { label: "Dashboard", href: home },
    { label: SHARED_ROUTE_LABELS[normalized] ?? humanizeSegment(normalized) },
  ];
}

export function getProfileHref(role: AppRole): string {
  return PROFILE_ROUTE[role];
}

export function canUseGlobalSearch(role: AppRole): boolean {
  return role === "ADMIN" || role === "MANAGER";
}
