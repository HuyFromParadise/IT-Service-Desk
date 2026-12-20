"use client";

import * as React from "react";
import { useQuery } from "@tanstack/react-query";
import { RotateCcw, Save } from "lucide-react";
import { toast } from "sonner";
import { ConfirmationDialog } from "@/components/shared";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Tabs,
  TabsContent,
  TabsList,
  TabsTrigger,
} from "@/components/ui/tabs";
import { getCategories } from "@/features/admin-categories/api";
import { useUnsavedChangesGuard } from "@/hooks/use-unsaved-changes-guard";
import { toApiError } from "@/lib/api-error";
import {
  SETTINGS_TABS,
  firstInvalidSettingsSection,
  getChangedSettingsSections,
  getSettingsErrorCount,
  hasSettingsErrors,
  sectionLabel,
  settingsEqual,
  validateSystemSettings,
  type GeneralSettings,
  type NotificationSettings,
  type SecuritySettings,
  type SettingsErrors,
  type SettingsTab,
  type SystemSettings,
  type TicketSettings,
} from "../model";
import {
  getServerSystemSettingsSnapshot,
  getSystemSettingsSnapshot,
  subscribeToSystemSettings,
  writeSystemSettings,
} from "../storage";
import { GeneralSettingsPanel } from "./general-settings-panel";
import { NotificationSettingsPanel } from "./notification-settings-panel";
import { SecuritySettingsPanel } from "./security-settings-panel";
import { TicketSettingsPanel } from "./ticket-settings-panel";

const EMPTY_ERRORS: SettingsErrors = {
  general: {},
  ticket: {},
  notification: {},
  security: {},
};

function isSettingsTab(value: string | null): value is SettingsTab {
  return SETTINGS_TABS.some((tab) => tab.id === value);
}

function errorMessage(error: unknown): string {
  return (
    toApiError(error).message ||
    "Could not load categories."
  );
}

function validateDraft(
  values: SystemSettings,
  categories: readonly { id: number }[] | undefined,
) {
  return validateSystemSettings(
    values,
    categories
      ? { activeCategoryIds: categories.map((category) => category.id) }
      : undefined,
  );
}

export function AdminSettings() {
  const saved = React.useSyncExternalStore(
    subscribeToSystemSettings,
    getSystemSettingsSnapshot,
    getServerSystemSettingsSnapshot,
  );
  const [draft, setDraft] = React.useState<SystemSettings | null>(null);
  const [activeTab, setActiveTab] = React.useState<SettingsTab>("general");
  const [submitted, setSubmitted] = React.useState(false);
  const [confirmSaveOpen, setConfirmSaveOpen] = React.useState(false);
  const [saveError, setSaveError] = React.useState<string | null>(null);
  const [savedNotice, setSavedNotice] = React.useState(false);
  const [generalPanelVersion, setGeneralPanelVersion] = React.useState(0);
  const validationSummaryRef = React.useRef<HTMLDivElement>(null);
  const focusSummaryAfterValidation = React.useRef(false);

  const categoriesQuery = useQuery({
    queryKey: ["categories", "admin", "active"],
    queryFn: ({ signal }) => getCategories({ signal }),
    select: (categories) => categories.filter((category) => category.active),
  });

  const values = draft ?? saved;
  const dirty = draft !== null && !settingsEqual(draft, saved);
  const errors = validateDraft(values, categoriesQuery.data);
  const visibleErrors = submitted ? errors : EMPTY_ERRORS;
  const errorCount = submitted ? getSettingsErrorCount(errors) : 0;
  const changedSections = getChangedSettingsSections(saved, values);

  React.useEffect(() => {
    if (!focusSummaryAfterValidation.current) return;
    if (!submitted || errorCount === 0) return;
    validationSummaryRef.current?.focus();
    focusSummaryAfterValidation.current = false;
  }, [submitted, errorCount]);

  const guard = useUnsavedChangesGuard(dirty);

  function updateSection<S extends keyof SystemSettings>(
    section: S,
    patch: Partial<SystemSettings[S]>,
  ) {
    setSavedNotice(false);
    setSaveError(null);
    setDraft((current) => {
      const base = current ?? saved;
      return {
        ...base,
        [section]: {
          ...base[section],
          ...patch,
        },
      } as SystemSettings;
    });
  }

  const updateGeneral = (patch: Partial<GeneralSettings>) =>
    updateSection("general", patch);
  const updateTicket = (patch: Partial<TicketSettings>) =>
    updateSection("ticket", patch);
  const updateNotification = (patch: Partial<NotificationSettings>) =>
    updateSection("notification", patch);
  const updateSecurity = (patch: Partial<SecuritySettings>) =>
    updateSection("security", patch);

  const handleSaveClick = () => {
    if (hasSettingsErrors(errors)) {
      focusSummaryAfterValidation.current = true;
      setSubmitted(true);
      const firstInvalid = firstInvalidSettingsSection(errors);
      if (firstInvalid) setActiveTab(firstInvalid);
      toast.error("Fix the highlighted fields before saving.");
      return;
    }
    setSubmitted(false);
    setConfirmSaveOpen(true);
  };

  const handleConfirmSave = () => {
    const success = writeSystemSettings(draft ?? saved);
    setConfirmSaveOpen(false);
    if (!success) {
      setSaveError(
        "Could not save settings in this browser. Local storage may be unavailable or full.",
      );
      toast.error("Could not save settings in this browser");
      return;
    }
    setDraft(null);
    setSubmitted(false);
    setSaveError(null);
    setSavedNotice(true);
    setGeneralPanelVersion((version) => version + 1);
    toast.success("Settings saved in this browser");
  };

  const handleReset = () => {
    setDraft(null);
    setSubmitted(false);
    setSaveError(null);
    setSavedNotice(false);
    setGeneralPanelVersion((version) => version + 1);
  };

  const changedSectionLabels = changedSections.map(sectionLabel);

  return (
    <div className="min-w-0 space-y-6">
      <header className="flex flex-wrap items-start justify-between gap-4">
        <div className="min-w-0 space-y-1">
          <div className="flex flex-wrap items-center gap-2">
            <h1 className="text-2xl font-semibold tracking-tight">
              System Settings
            </h1>
            {dirty ? (
              <Badge
                role="status"
                aria-live="polite"
                variant="outline"
                className="border-amber-300 bg-amber-50 text-amber-800 dark:border-amber-900/60 dark:bg-amber-950/50 dark:text-amber-200"
              >
                Unsaved changes
              </Badge>
            ) : null}
          </div>
          <p className="text-sm text-muted-foreground">
            Configure organization defaults, ticket rules, notification channels
            and security policies.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Button
            type="button"
            variant="outline"
            disabled={!dirty}
            onClick={handleReset}
          >
            <RotateCcw aria-hidden="true" />
            Reset changes
          </Button>
          <Button
            type="button"
            disabled={!dirty}
            onClick={handleSaveClick}
          >
            <Save aria-hidden="true" />
            Save settings
          </Button>
        </div>
      </header>

      <p
        role="note"
        className="rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-sm text-amber-900 dark:border-amber-900/60 dark:bg-amber-950/50 dark:text-amber-200"
      >
        No system settings API is available yet. Changes are saved in this
        browser only and are not applied server-wide.
      </p>

      {saveError ? (
        <div
          role="alert"
          className="rounded-lg border border-destructive/30 bg-destructive/10 px-3 py-2 text-sm text-destructive"
        >
          {saveError}
        </div>
      ) : null}

      {submitted && errorCount > 0 ? (
        <div
          ref={validationSummaryRef}
          role="alert"
          tabIndex={-1}
          className="rounded-lg border border-destructive/30 bg-destructive/10 px-3 py-2 text-sm text-destructive outline-none focus-visible:ring-3 focus-visible:ring-ring/50"
        >
          {errorCount} {errorCount === 1 ? "field needs" : "fields need"}{" "}
          attention before saving.
        </div>
      ) : null}

      {savedNotice ? (
        <p
          role="status"
          className="rounded-lg border border-green-600/30 bg-green-50 px-3 py-2 text-sm text-green-800 dark:bg-green-950/40 dark:text-green-300"
        >
          Settings saved in this browser.
        </p>
      ) : null}

      <Tabs
        value={activeTab}
        onValueChange={(value) => {
          if (isSettingsTab(value)) setActiveTab(value);
        }}
        className="gap-6"
      >
        <TabsList
          aria-label="Settings sections"
          className="h-auto w-fit max-w-full flex-wrap"
        >
          {SETTINGS_TABS.map((tab) => (
            <TabsTrigger key={tab.id} value={tab.id}>
              {tab.label}
            </TabsTrigger>
          ))}
        </TabsList>

        <TabsContent value="general">
          <GeneralSettingsPanel
            key={generalPanelVersion}
            value={values.general}
            errors={visibleErrors.general}
            onChange={updateGeneral}
          />
        </TabsContent>

        <TabsContent value="ticket">
          <TicketSettingsPanel
            value={values.ticket}
            errors={visibleErrors.ticket}
            categories={categoriesQuery.data}
            categoriesLoading={categoriesQuery.isPending}
            categoriesError={
              categoriesQuery.isError
                ? errorMessage(categoriesQuery.error)
                : null
            }
            onRetryCategories={() => void categoriesQuery.refetch()}
            onChange={updateTicket}
          />
        </TabsContent>

        <TabsContent value="notification">
          <NotificationSettingsPanel
            value={values.notification}
            onChange={updateNotification}
          />
        </TabsContent>

        <TabsContent value="security">
          <SecuritySettingsPanel
            value={values.security}
            errors={visibleErrors.security}
            onChange={updateSecurity}
          />
        </TabsContent>
      </Tabs>

      <ConfirmationDialog
        open={confirmSaveOpen}
        onOpenChange={setConfirmSaveOpen}
        title="Save system settings?"
        description={
          changedSectionLabels.length > 0
            ? `Save changes to ${changedSectionLabels.join(
                ", ",
              )}? These settings are stored in this browser only because no system settings API is available yet.`
            : "These settings are stored in this browser only because no system settings API is available yet."
        }
        confirmLabel="Save changes"
        cancelLabel="Cancel"
        onConfirm={handleConfirmSave}
      />

      <ConfirmationDialog
        open={guard.pendingHref !== null}
        onOpenChange={(open) => {
          if (!open) guard.stay();
        }}
        title="Leave without saving?"
        description="Your unsaved system settings will be lost."
        confirmLabel="Leave page"
        cancelLabel="Stay on page"
        onConfirm={guard.leave}
      />
    </div>
  );
}
