"use client";

import * as React from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { getInitials } from "@/lib/format";
import { LANGUAGE_OPTIONS, TIMEZONE_OPTIONS, validateLogoFile, type GeneralSettings } from "../model";
import { BrowserOnlyNote, FieldError, inputClass } from "./settings-controls";

interface GeneralSettingsPanelProps {
  value: GeneralSettings;
  errors: Partial<Record<keyof GeneralSettings, string>>;
  onChange: (patch: Partial<GeneralSettings>) => void;
}

export function GeneralSettingsPanel({
  value,
  errors,
  onChange,
}: GeneralSettingsPanelProps) {
  const inputRef = React.useRef<HTMLInputElement>(null);
  const [logoError, setLogoError] = React.useState<string | null>(null);

  const onLogoChange = (event: React.ChangeEvent<HTMLInputElement>) => {
    setLogoError(null);
    const file = event.target.files?.[0];
    event.target.value = "";
    if (!file) return;

    const validation = validateLogoFile(file);
    if (validation) {
      setLogoError(validation);
      return;
    }

    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === "string") {
        onChange({ logoDataUrl: reader.result });
      }
    };
    reader.onerror = () => {
      setLogoError("Could not read that image. Please try another file.");
    };
    reader.readAsDataURL(file);
  };

  return (
    <section aria-label="General settings" className="space-y-6">
      <div className="space-y-1">
        <h2 className="text-lg font-semibold">General Settings</h2>
        <p className="text-sm text-muted-foreground">
          Organization identity, branding and regional defaults.
        </p>
      </div>

      <BrowserOnlyNote>
        App name, company, logo, timezone and language are stored in this
        browser only until a system settings API exists.
      </BrowserOnlyNote>

      <div className="grid gap-4 md:grid-cols-2">
        <div className="space-y-2">
          <Label htmlFor="settings-app-name">Application name</Label>
          <Input
            id="settings-app-name"
            value={value.appName}
            aria-invalid={errors.appName ? "true" : "false"}
            aria-describedby={
              errors.appName ? "settings-app-name-error" : undefined
            }
            onChange={(event) => onChange({ appName: event.target.value })}
          />
          <FieldError
            id="settings-app-name-error"
            message={errors.appName}
          />
        </div>

        <div className="space-y-2">
          <Label htmlFor="settings-company-name">Company name</Label>
          <Input
            id="settings-company-name"
            value={value.companyName}
            aria-invalid={errors.companyName ? "true" : "false"}
            aria-describedby={
              errors.companyName ? "settings-company-name-error" : undefined
            }
            onChange={(event) => onChange({ companyName: event.target.value })}
          />
          <FieldError
            id="settings-company-name-error"
            message={errors.companyName}
          />
        </div>

        <div className="space-y-2">
          <Label htmlFor="settings-timezone">Timezone</Label>
          <select
            id="settings-timezone"
            className={inputClass}
            value={value.timezone}
            aria-invalid={errors.timezone ? "true" : "false"}
            aria-describedby={
              errors.timezone ? "settings-timezone-error" : undefined
            }
            onChange={(event) => onChange({ timezone: event.target.value })}
          >
            {TIMEZONE_OPTIONS.map((option) => (
              <option key={option.value} value={option.value}>
                {option.label}
              </option>
            ))}
          </select>
          <FieldError
            id="settings-timezone-error"
            message={errors.timezone}
          />
        </div>

        <div className="space-y-2">
          <Label htmlFor="settings-language">Language</Label>
          <select
            id="settings-language"
            className={inputClass}
            value={value.language}
            aria-invalid={errors.language ? "true" : "false"}
            aria-describedby={
              errors.language ? "settings-language-error" : undefined
            }
            onChange={(event) => onChange({ language: event.target.value })}
          >
            {LANGUAGE_OPTIONS.map((option) => (
              <option key={option.value} value={option.value}>
                {option.label}
              </option>
            ))}
          </select>
          <FieldError
            id="settings-language-error"
            message={errors.language}
          />
        </div>
      </div>

      <div className="space-y-3 rounded-lg border border-border p-4">
        <div>
          <p className="text-sm font-medium">Logo preview</p>
          <p className="text-xs text-muted-foreground">
            PNG, JPG or WebP up to 256 KB. Stored in this browser only.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-4">
          {value.logoDataUrl ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img
              src={value.logoDataUrl}
              alt="Logo preview"
              className="size-16 rounded-xl border border-border object-cover"
            />
          ) : (
            <div
              aria-hidden="true"
              className="flex size-16 items-center justify-center rounded-xl border border-border bg-muted text-lg font-semibold text-muted-foreground"
            >
              {getInitials(value.companyName || value.appName)}
            </div>
          )}
          <div className="flex flex-wrap items-center gap-2">
            <label htmlFor="settings-logo-upload" className="sr-only">
              Upload logo file
            </label>
            <input
              ref={inputRef}
              id="settings-logo-upload"
              type="file"
              accept="image/png,image/jpeg,image/webp"
              className="sr-only"
              tabIndex={-1}
              aria-hidden="true"
              aria-describedby={
                logoError || errors.logoDataUrl
                  ? "settings-logo-error"
                  : undefined
              }
              onChange={onLogoChange}
            />
            <Button
              type="button"
              variant="outline"
              size="sm"
              aria-describedby={
                logoError || errors.logoDataUrl
                  ? "settings-logo-error"
                  : undefined
              }
              onClick={() => inputRef.current?.click()}
            >
              Upload logo
            </Button>
            {value.logoDataUrl ? (
              <Button
                type="button"
                variant="ghost"
                size="sm"
                onClick={() => {
                  setLogoError(null);
                  onChange({ logoDataUrl: "" });
                }}
              >
                Remove logo
              </Button>
            ) : null}
          </div>
        </div>
        {logoError || errors.logoDataUrl ? (
          <p id="settings-logo-error" className="text-sm text-destructive">
            {logoError ?? errors.logoDataUrl}
          </p>
        ) : null}
      </div>
    </section>
  );
}
