import Link from "next/link";
import { Check, Minus } from "lucide-react";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { API_ROLES } from "@/types/api";
import {
  PERMISSION_GROUPS,
  ROLE_DESCRIPTIONS,
  roleHasPermission,
} from "../model";
import { USER_ROLE_LABELS } from "@/features/admin-users/model";

export function PermissionsMatrix() {
  return (
    <div className="space-y-4">
      <p
        role="note"
        className="rounded-lg border border-blue-200 bg-blue-50 px-3 py-2 text-sm text-blue-800 dark:border-blue-900/60 dark:bg-blue-950/50 dark:text-blue-200"
      >
        Static reference matrix. The backend does not expose permission data
        yet, so these grant indicators are informational and are not used for
        client-side authorization.
      </p>

      <Table>
        <caption className="sr-only">permission matrix</caption>
        <TableHeader>
          <TableRow>
            <TableHead>Permission Group</TableHead>
            {API_ROLES.map((role) => (
              <TableHead key={role} className="text-center">
                <Link
                  href={`/admin/roles/${role}`}
                  className="underline-offset-4 hover:underline"
                  title={ROLE_DESCRIPTIONS[role]}
                >
                  {USER_ROLE_LABELS[role] ?? role}
                </Link>
              </TableHead>
            ))}
          </TableRow>
        </TableHeader>
        <TableBody>
          {PERMISSION_GROUPS.map((group) => (
            <TableRow key={group.id}>
              <TableCell className="font-medium">{group.label}</TableCell>
              {API_ROLES.map((role) => {
                const granted = roleHasPermission(role, group.id);
                return (
                  <TableCell key={role} className="text-center">
                    {granted ? (
                      <Check
                        aria-hidden="true"
                        className="mx-auto size-4 text-green-700 dark:text-green-400"
                      />
                    ) : (
                      <Minus
                        aria-hidden="true"
                        className="mx-auto size-4 text-muted-foreground"
                      />
                    )}
                    <span className="sr-only">
                      {granted ? "Granted" : "Not granted"}
                    </span>
                  </TableCell>
                );
              })}
            </TableRow>
          ))}
        </TableBody>
      </Table>
    </div>
  );
}
