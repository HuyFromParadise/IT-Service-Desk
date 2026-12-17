import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { APP_ROLES } from "@/lib/permissions";
import { navPathsForRole } from "./navigation";

const SHARED_ROUTES = [
  "/notifications",
  "/account/settings",
  "/account/change-password",
];

const PROFILE_ROUTES = [
  "/admin/profile",
  "/manager/profile",
  "/agent/profile",
  "/employee/profile",
];

function appPathForRoute(route: string): string {
  return path.join(process.cwd(), "src", "app", "(dashboard)", ...route.split("/").filter(Boolean), "page.tsx");
}

describe("dashboard placeholder routes", () => {
  const routes = new Set<string>([...SHARED_ROUTES, ...PROFILE_ROUTES]);
  for (const role of APP_ROLES) {
    for (const route of navPathsForRole(role)) {
      routes.add(route);
    }
  }

  it.each([...routes].sort())("has a page for %s", (route) => {
    expect(fs.existsSync(appPathForRoute(route))).toBe(true);
  });
});
