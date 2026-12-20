"use client";

import { Badge } from "@/components/ui/badge";
import {
  NOTIFICATION_TEMPLATES,
  type NotificationSettings,
} from "../model";
import { BrowserOnlyNote, SettingsSwitch } from "./settings-controls";

interface NotificationSettingsPanelProps {
  value: NotificationSettings;
  onChange: (patch: Partial<NotificationSettings>) => void;
}

export function NotificationSettingsPanel({
  value,
  onChange,
}: NotificationSettingsPanelProps) {
  return (
    <section aria-label="Notification settings" className="space-y-6">
      <div className="space-y-1">
        <h2 className="text-lg font-semibold">Notification Settings</h2>
        <p className="text-sm text-muted-foreground">
          Delivery channel drafts and the read-only notification template
          catalog.
        </p>
      </div>

      <BrowserOnlyNote>
        Channel toggles are local drafts. The server currently creates in-app
        notifications only; email delivery and policy-driven SLA alerts are not
        applied from this browser yet.
      </BrowserOnlyNote>

      <div className="divide-y divide-border rounded-lg border border-border px-4">
        <SettingsSwitch
          id="settings-email-enabled"
          label="Email notifications"
          description="Email ticket updates to users (no email delivery endpoint is connected)."
          checked={value.emailEnabled}
          onChange={(emailEnabled) => onChange({ emailEnabled })}
        />
        <SettingsSwitch
          id="settings-inapp-enabled"
          label="In-app notifications"
          description="Show updates in the notification bell through the existing notification service."
          checked={value.inAppEnabled}
          onChange={(inAppEnabled) => onChange({ inAppEnabled })}
        />
        <SettingsSwitch
          id="settings-sla-alerts-enabled"
          label="SLA alerts"
          description="Warn assignees and managers about SLAs nearing or past their deadline."
          checked={value.slaAlertsEnabled}
          onChange={(slaAlertsEnabled) => onChange({ slaAlertsEnabled })}
        />
      </div>

      <section
        aria-labelledby="notification-templates-heading"
        className="space-y-3"
      >
        <div className="space-y-1">
          <h3
            id="notification-templates-heading"
            className="text-base font-semibold"
          >
            Notification templates
          </h3>
          <p className="text-sm text-muted-foreground">
            Read-only: the backend has no notification template endpoint, so
            message wording is controlled by the server code.
          </p>
        </div>

        <ul className="grid gap-3 md:grid-cols-2">
          {NOTIFICATION_TEMPLATES.map((template) => (
            <li
              key={template.type}
              className="space-y-2 rounded-lg border border-border p-3"
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="text-sm font-medium">{template.name}</p>
                <Badge variant="outline">Read-only</Badge>
              </div>
              <code className="block text-xs text-muted-foreground">
                {template.type}
              </code>
              <p className="text-sm text-muted-foreground">
                {template.description}
              </p>
              <div className="flex flex-wrap gap-1.5">
                {template.channels.map((channel) => (
                  <Badge key={channel} variant="secondary">
                    {channel}
                  </Badge>
                ))}
              </div>
            </li>
          ))}
        </ul>
      </section>
    </section>
  );
}
