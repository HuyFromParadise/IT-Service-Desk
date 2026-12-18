"use client";

import * as React from "react";
import { Calendar, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { cn } from "@/lib/utils";

export interface DateRange {
  from: string;
  to: string;
}

interface DateRangePickerProps {
  from?: string;
  to?: string;
  onChange: (range: DateRange) => void;
  /** Earliest selectable date in ISO `YYYY-MM-DD` form. */
  min?: string;
  /** Latest selectable date in ISO `YYYY-MM-DD` form. */
  max?: string;
  className?: string;
}

export function DateRangePicker({
  from = "",
  to = "",
  onChange,
  min,
  max,
  className,
}: DateRangePickerProps) {
  const fromId = React.useId();
  const toId = React.useId();
  const invalid = Boolean(from && to && from > to);
  const hasValue = Boolean(from || to);

  return (
    <fieldset className={cn("min-w-0", className)}>
      <legend className="mb-1 flex items-center gap-1.5 text-xs font-medium text-muted-foreground">
        <Calendar className="size-3.5" aria-hidden="true" />
        Date range
      </legend>

      <div className="flex flex-wrap items-end gap-2">
        <div className="flex flex-col gap-1">
          <label htmlFor={fromId} className="text-xs text-muted-foreground">
            Start date
          </label>
          <Input
            id={fromId}
            type="date"
            value={from}
            min={min}
            max={invalid ? undefined : max}
            aria-invalid={invalid || undefined}
            onChange={(event) =>
              onChange({ from: event.target.value, to })
            }
            className="w-40"
          />
        </div>

        <span className="pb-2 text-xs text-muted-foreground" aria-hidden="true">
          to
        </span>

        <div className="flex flex-col gap-1">
          <label htmlFor={toId} className="text-xs text-muted-foreground">
            End date
          </label>
          <Input
            id={toId}
            type="date"
            value={to}
            min={invalid ? undefined : from || min}
            max={max}
            aria-invalid={invalid || undefined}
            onChange={(event) =>
              onChange({ from, to: event.target.value })
            }
            className="w-40"
          />
        </div>

        {hasValue ? (
          <Button
            type="button"
            variant="ghost"
            size="icon-sm"
            aria-label="Clear dates"
            onClick={() => onChange({ from: "", to: "" })}
          >
            <X aria-hidden="true" />
          </Button>
        ) : null}
      </div>

      {invalid ? (
        <p role="alert" className="mt-1.5 text-xs text-destructive">
          Start date must be on or before end date
        </p>
      ) : null}
    </fieldset>
  );
}
