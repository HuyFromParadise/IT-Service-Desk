"use client";

import { RotateCw } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  TICKET_PRIORITIES,
  TICKET_PRIORITY_META,
} from "@/constants/ticket";
import type { CategoryResponse } from "@/types/api";
import {
  formatTicketNumberPreview,
  isValidTicketPrefix,
  normalizeTicketPrefix,
  type TicketSettings,
} from "../model";
import {
  BrowserOnlyNote,
  FieldError,
  SettingsSwitch,
  inputClass,
} from "./settings-controls";

interface TicketSettingsPanelProps {
  value: TicketSettings;
  errors: Partial<Record<keyof TicketSettings, string>>;
  categories: CategoryResponse[] | undefined;
  categoriesLoading: boolean;
  categoriesError: string | null;
  onRetryCategories: () => void;
  onChange: (patch: Partial<TicketSettings>) => void;
}

export function TicketSettingsPanel({
  value,
  errors,
  categories,
  categoriesLoading,
  categoriesError,
  onRetryCategories,
  onChange,
}: TicketSettingsPanelProps) {
  const prefixValid = isValidTicketPrefix(value.prefix);
  // Defensive filter even though the parent query selects active categories.
  const categoryList = (categories ?? []).filter((category) => category.active);
  const hasSelectedCategory = categoryList.some(
    (category) => String(category.id) === value.defaultCategoryId,
  );

  return (
    <section aria-label="Ticket settings" className="space-y-6">
      <div className="space-y-1">
        <h2 className="text-lg font-semibold">Ticket Settings</h2>
        <p className="text-sm text-muted-foreground">
          Ticket numbering, creation defaults and reopening rules.
        </p>
      </div>

      <BrowserOnlyNote>
        Prefix, defaults and reopening rules are stored in this browser only.
        The backend still generates TKT-YYYYMMDD-XXXXX numbers and requires a
        reason when a creator or manager reopens a ticket.
      </BrowserOnlyNote>

      <div className="grid gap-4 md:grid-cols-2">
        <div className="space-y-2">
          <Label htmlFor="settings-ticket-prefix">Ticket number prefix</Label>
          <Input
            id="settings-ticket-prefix"
            value={value.prefix}
            maxLength={6}
            aria-invalid={errors.prefix ? "true" : "false"}
            aria-describedby={
              errors.prefix
                ? "settings-ticket-prefix-error"
                : "settings-ticket-prefix-hint"
            }
            onChange={(event) =>
              onChange({ prefix: normalizeTicketPrefix(event.target.value) })
            }
          />
          <p
            id="settings-ticket-prefix-hint"
            className="text-xs text-muted-foreground"
          >
            2-6 uppercase letters or digits, starting with a letter.
          </p>
          <FieldError
            id="settings-ticket-prefix-error"
            message={errors.prefix}
          />
        </div>

        <div className="space-y-2">
          <p className="text-sm font-medium">Ticket number preview</p>
          <div className="flex min-h-8 items-center rounded-lg border border-dashed border-border bg-muted/40 px-3 py-1.5">
            <code
              data-testid="ticket-prefix-preview"
              aria-live="polite"
              className="text-sm font-medium"
            >
              {prefixValid
                ? formatTicketNumberPreview(value.prefix)
                : "Enter a valid prefix to preview the ticket number."}
            </code>
          </div>
          <p className="text-xs text-muted-foreground">
            Preview uses today&apos;s local date and a sample 5-character
            suffix.
          </p>
        </div>

        <div className="space-y-2">
          <Label htmlFor="settings-default-priority">Default priority</Label>
          <select
            id="settings-default-priority"
            className={inputClass}
            value={value.defaultPriority}
            aria-invalid={errors.defaultPriority ? "true" : "false"}
            aria-describedby={
              errors.defaultPriority
                ? "settings-default-priority-error"
                : undefined
            }
            onChange={(event) =>
              onChange({
                defaultPriority: event.target
                  .value as TicketSettings["defaultPriority"],
              })
            }
          >
            {TICKET_PRIORITIES.map((priority) => (
              <option key={priority} value={priority}>
                {TICKET_PRIORITY_META[priority].label}
              </option>
            ))}
          </select>
          <FieldError
            id="settings-default-priority-error"
            message={errors.defaultPriority}
          />
        </div>

        <div className="space-y-2">
          <Label htmlFor="settings-default-category">Default category</Label>
          <select
            id="settings-default-category"
            className={inputClass}
            value={value.defaultCategoryId}
            disabled={categoriesLoading}
            aria-busy={categoriesLoading}
            aria-invalid={errors.defaultCategoryId ? "true" : "false"}
            aria-describedby={
              errors.defaultCategoryId
                ? "settings-default-category-error"
                : undefined
            }
            onChange={(event) =>
              onChange({ defaultCategoryId: event.target.value })
            }
          >
            <option value="">No default category</option>
            {categoryList.map((category) => (
              <option key={category.id} value={String(category.id)}>
                {category.name}
              </option>
            ))}
            {value.defaultCategoryId && !hasSelectedCategory ? (
              <option value={value.defaultCategoryId}>
                Category #{value.defaultCategoryId} (unavailable)
              </option>
            ) : null}
          </select>
          {categoriesLoading ? (
            <p role="status" className="text-xs text-muted-foreground">
              Loading categories...
            </p>
          ) : null}
          {categoriesError ? (
            <div
              role="alert"
              className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-sm text-amber-900 dark:border-amber-900/60 dark:bg-amber-950/50 dark:text-amber-200"
            >
              <span>Could not load categories: {categoriesError}</span>
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={onRetryCategories}
              >
                <RotateCw aria-hidden="true" />
                Retry categories
              </Button>
            </div>
          ) : null}
          {!categoriesLoading && !categoriesError && categoryList.length === 0 ? (
            <p className="text-xs text-muted-foreground">
              No active categories are available. The default category will
              stay unset.
            </p>
          ) : null}
          {!categoriesLoading &&
          !categoriesError &&
          value.defaultCategoryId &&
          !hasSelectedCategory ? (
            <p className="text-xs text-amber-700 dark:text-amber-300">
              The selected category is no longer active. Choose another
              category or clear the default.
            </p>
          ) : null}
          <FieldError
            id="settings-default-category-error"
            message={errors.defaultCategoryId}
          />
        </div>
      </div>

      <div className="divide-y divide-border rounded-lg border border-border px-4">
        <SettingsSwitch
          id="settings-reopen-enabled"
          label="Allow ticket reopening"
          description="Allow the ticket creator or a manager to reopen resolved tickets. The backend requires a reason."
          checked={value.reopenEnabled}
          onChange={(reopenEnabled) => onChange({ reopenEnabled })}
        />
        <div className="space-y-2 py-4">
          <Label htmlFor="settings-reopen-window">Reopen window (days)</Label>
          <Input
            id="settings-reopen-window"
            type="number"
            min={1}
            max={30}
            value={value.reopenWindowDays}
            disabled={!value.reopenEnabled}
            aria-invalid={errors.reopenWindowDays ? "true" : "false"}
            aria-describedby={
              errors.reopenWindowDays
                ? "settings-reopen-window-error"
                : "settings-reopen-window-hint"
            }
            onChange={(event) =>
              onChange({ reopenWindowDays: event.target.value })
            }
          />
          <p
            id="settings-reopen-window-hint"
            className="text-xs text-muted-foreground"
          >
            Number of days after resolution during which a reopen is allowed
            by this local policy draft.
          </p>
          <FieldError
            id="settings-reopen-window-error"
            message={errors.reopenWindowDays}
          />
        </div>
      </div>
    </section>
  );
}
