"use client";

import * as React from "react";
import { useSyncExternalStore } from "react";
import { toast } from "sonner";
import { ErrorState } from "@/components/shared";
import { useAuthStore } from "@/stores/auth-store";
import { preferencesKey } from "../keys";
import {
  DEFAULT_ACCOUNT_PREFERENCES,
  parseAccountPreferences,
  type AccountPreferences,
} from "../local-preferences";
import { useStoredPreference } from "../use-stored-preference";

const PREFERENCE_ROWS: ReadonlyArray<{
  key: keyof AccountPreferences;
  label: string;
  description: string;
}> = [
  {
    key: "emailNotifications",
    label: "Email notifications",
    description: "Receive ticket and account updates by email.",
  },
  {
    key: "inAppNotifications",
    label: "In-app notifications",
    description: "Show updates in the notification bell.",
  },
  {
    key: "ticketUpdates",
    label: "Ticket updates",
    description: "Notify me when a ticket I follow changes status or gains a reply.",
  },
  {
    key: "slaAlerts",
    label: "SLA alerts",
    description: "Warn me when a ticket is approaching or past its SLA.",
  },
];

function NoopClientSnapshot() {
  // Hydration-safe marker: false during SSR, true on the client.
  return useSyncExternalStore(
    () => () => {},
    () => true,
    () => false,
  );
}

export function AccountSettings() {
  const user = useAuthStore((state) => state.user);
  const mounted = NoopClientSnapshot();
  const [saved, setSaved] = React.useState(false);

  const key = user ? preferencesKey(user.id) : "sd:account:anonymous:preferences";
  const [rawPreferences, setRawPreferences] = useStoredPreference(
    key,
    JSON.stringify(DEFAULT_ACCOUNT_PREFERENCES),
  );

  if (!user) {
    return (
      <div className="space-y-6">
        <h1 className="text-2xl font-semibold tracking-tight">
          Account Settings
        </h1>
        <ErrorState
          title="Account settings unavailable"
          description="We could not determine which account is signed in. Please sign in again."
        />
      </div>
    );
  }

  const preferences = parseAccountPreferences(rawPreferences);

  const toggle = (preference: keyof AccountPreferences) => {
    const next = { ...preferences, [preference]: !preferences[preference] };
    setRawPreferences(JSON.stringify(next));
    setSaved(true);
    toast.success("Notification preferences saved");
  };

  const timeZone = mounted
    ? Intl.DateTimeFormat().resolvedOptions().timeZone || "UTC"
    : "";
  const localTime = mounted
    ? new Intl.DateTimeFormat("en-US", {
        dateStyle: "medium",
        timeStyle: "short",
      }).format(new Date())
    : "";

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">
          Account Settings
        </h1>
        <p className="text-sm text-muted-foreground">
          Manage how you are notified and review the timezone used for your
          account.
        </p>
      </div>

      <section
        aria-label="Notification Preferences"
        className="space-y-4 rounded-xl bg-card p-4 ring-1 ring-foreground/10 sm:p-6"
      >
        <div>
          <h2 className="text-lg font-semibold">Notification Preferences</h2>
          <p className="text-sm text-muted-foreground">
            Choose which updates you want to receive. Preferences are saved in
            this browser until account settings sync is available on the
            server.
          </p>
        </div>

        <ul className="divide-y divide-border">
          {PREFERENCE_ROWS.map((row) => {
            const labelId = `pref-${row.key}-label`;
            const descriptionId = `pref-${row.key}-description`;
            const checked = preferences[row.key];
            return (
              <li
                key={row.key}
                className="flex flex-wrap items-center justify-between gap-3 py-3"
              >
                <div className="min-w-0 space-y-0.5">
                  <p id={labelId} className="text-sm font-medium">
                    {row.label}
                  </p>
                  <p
                    id={descriptionId}
                    className="text-xs text-muted-foreground"
                  >
                    {row.description}
                  </p>
                </div>
                <button
                  type="button"
                  role="switch"
                  aria-checked={checked}
                  aria-labelledby={labelId}
                  aria-describedby={descriptionId}
                  onClick={() => toggle(row.key)}
                  className={`relative inline-flex h-6 w-11 shrink-0 items-center rounded-full border-2 border-transparent transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background ${
                    checked ? "bg-primary" : "bg-muted-foreground/30"
                  }`}
                >
                  <span
                    aria-hidden="true"
                    className={`pointer-events-none block size-5 rounded-full bg-background shadow-sm transition-transform ${
                      checked ? "translate-x-5" : "translate-x-0"
                    }`}
                  />
                </button>
              </li>
            );
          })}
        </ul>

        {saved ? (
          <p
            role="status"
            className="text-sm text-green-700 dark:text-green-400"
          >
            Notification preferences saved.
          </p>
        ) : null}
      </section>

      <section
        aria-label="Timezone"
        className="space-y-4 rounded-xl bg-card p-4 ring-1 ring-foreground/10 sm:p-6"
      >
        <div>
          <h2 className="text-lg font-semibold">Timezone</h2>
          <p className="text-sm text-muted-foreground">
            The timezone used here follows this device. All displayed
            timestamps use it.
          </p>
        </div>
        <dl className="grid gap-3 sm:grid-cols-2">
          <div className="rounded-lg border border-border bg-muted/30 p-3">
            <dt className="text-xs font-medium text-muted-foreground">
              Device timezone
            </dt>
            <dd className="mt-1 text-sm font-medium">
              {mounted ? timeZone : "Detecting..."}
            </dd>
          </div>
          <div className="rounded-lg border border-border bg-muted/30 p-3">
            <dt className="text-xs font-medium text-muted-foreground">
              Current local time
            </dt>
            <dd className="mt-1 text-sm font-medium">
              {mounted ? localTime : "—"}
            </dd>
          </div>
        </dl>
      </section>
    </div>
  );
}
