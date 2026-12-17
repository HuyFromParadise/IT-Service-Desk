import type { ReactNode } from "react";
import { getBreadcrumbs } from "@/constants/navigation";
import { Card, CardContent } from "@/components/ui/card";
import type { AppRole } from "@/lib/permissions";
import { PageHeader } from "./page-header";

interface PlaceholderPageProps {
  role: AppRole;
  path: string;
  title: string;
  description: string;
  children?: ReactNode;
}

/**
 * Day 4 placeholder for a screen scheduled on a later day. It proves the
 * route, shell, breadcrumbs and role guard are wired before feature work.
 */
export function PlaceholderPage({
  role,
  path,
  title,
  description,
  children,
}: PlaceholderPageProps) {
  const breadcrumbs = getBreadcrumbs(role, path);

  return (
    <div className="mx-auto w-full max-w-6xl">
      <PageHeader
        title={title}
        description={description}
        breadcrumbs={breadcrumbs.length > 1 ? breadcrumbs : undefined}
      />
      <Card>
        <CardContent className="flex min-h-40 items-center justify-center p-6 text-center text-sm text-muted-foreground">
          {children ??
            "This screen is scheduled for a later milestone. Navigation and access control are ready."}
        </CardContent>
      </Card>
    </div>
  );
}
