"use client";

import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  SECURITY_FIELD_RULES,
  SECURITY_SERVER_DEFAULTS,
  type SecuritySettings,
} from "../model";
import { BrowserOnlyNote, FieldError } from "./settings-controls";

interface SecuritySettingsPanelProps {
  value: SecuritySettings;
  errors: Partial<Record<keyof SecuritySettings, string>>;
  onChange: (patch: Partial<SecuritySettings>) => void;
}

export function SecuritySettingsPanel({
  value,
  errors,
  onChange,
}: SecuritySettingsPanelProps) {
  return (
    <section aria-label="Security settings" className="space-y-6">
      <div className="space-y-1">
        <h2 className="text-lg font-semibold">Security Settings</h2>
        <p className="text-sm text-muted-foreground">
          Session, password and lockout policy drafts plus the values the
          current server configuration enforces.
        </p>
      </div>

      <BrowserOnlyNote>
        Policy values below are browser-local drafts and are not enforced by
        the server until a system settings API exists. The fixed server
        configuration is shown separately for reference.
      </BrowserOnlyNote>

      <div className="grid gap-4 md:grid-cols-2">
        {SECURITY_FIELD_RULES.map((field) => {
          const error = errors[field.key];
          const errorId = `settings-security-${field.key}-error`;
          const hintId = `settings-security-${field.key}-hint`;
          return (
            <div key={field.key} className="space-y-2">
              <Label htmlFor={`settings-security-${field.key}`}>
                {field.label}
              </Label>
              <Input
                id={`settings-security-${field.key}`}
                type="number"
                min={field.min}
                max={field.max}
                step={1}
                value={value[field.key]}
                aria-invalid={error ? "true" : "false"}
                aria-describedby={
                  [error ? errorId : null, field.hint ? hintId : null]
                    .filter(Boolean)
                    .join(" ") || undefined
                }
                onChange={(event) =>
                  onChange({ [field.key]: event.target.value })
                }
              />
              {field.hint ? (
                <p id={hintId} className="text-xs text-muted-foreground">
                  {field.hint}
                </p>
              ) : null}
              <FieldError id={errorId} message={error} />
            </div>
          );
        })}
      </div>

      <section
        aria-label="Currently enforced by the server"
        className="space-y-3 rounded-lg border border-border p-4"
      >
        <div>
          <h3 className="text-base font-semibold">
            Currently enforced by the server
          </h3>
          <p className="text-xs text-muted-foreground">
            Read-only reference values from the running backend configuration.
          </p>
        </div>
        <dl className="grid gap-3 sm:grid-cols-2">
          {SECURITY_SERVER_DEFAULTS.map((fact) => (
            <div
              key={fact.label}
              className="rounded-lg border border-border bg-muted/30 p-3"
            >
              <dt className="text-xs font-medium text-muted-foreground">
                {fact.label}
              </dt>
              <dd className="mt-1 text-sm font-medium">{fact.value}</dd>
            </div>
          ))}
        </dl>
        <p role="note" className="text-xs text-muted-foreground">
          No passwords, access tokens, refresh tokens, signing keys or other
          secret values are displayed, entered or stored on this page.
        </p>
      </section>
    </section>
  );
}
