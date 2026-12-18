"use client";

import * as React from "react";
import { ChevronDown, SlidersHorizontal, X } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

export interface ActiveFilter {
  key: string;
  label: string;
  value: string;
}

interface FilterPanelProps {
  children: React.ReactNode;
  activeFilters?: readonly ActiveFilter[];
  onRemoveFilter?: (key: string) => void;
  onClearAll?: () => void;
  defaultOpen?: boolean;
  className?: string;
}

export function FilterPanel({
  children,
  activeFilters = [],
  onRemoveFilter,
  onClearAll,
  defaultOpen = false,
  className,
}: FilterPanelProps) {
  const [open, setOpen] = React.useState(defaultOpen);
  const contentId = React.useId();
  const hasActiveFilters = activeFilters.length > 0;

  return (
    <section
      aria-label="Filters"
      className={cn("rounded-lg border bg-card", className)}
    >
      <div className="flex items-center justify-between gap-2 px-3 py-2">
        <Button
          type="button"
          variant="ghost"
          size="sm"
          aria-expanded={open}
          aria-controls={contentId}
          onClick={() => setOpen((previous) => !previous)}
        >
          <SlidersHorizontal aria-hidden="true" />
          Filters
          <ChevronDown
            aria-hidden="true"
            className={cn("transition-transform", open && "rotate-180")}
          />
        </Button>

        {hasActiveFilters && onClearAll ? (
          <Button type="button" variant="ghost" size="xs" onClick={onClearAll}>
            Clear all
          </Button>
        ) : null}
      </div>

      {open ? (
        <div
          id={contentId}
          className="space-y-3 border-t px-3 py-3 text-sm"
        >
          {children}
          {hasActiveFilters ? (
            <div className="flex flex-wrap gap-1.5">
              {activeFilters.map((filter) => (
                <Badge
                  key={filter.key}
                  variant="secondary"
                  className="gap-1 py-1 pr-1"
                >
                  {filter.label}: {filter.value}
                  {onRemoveFilter ? (
                    <button
                      type="button"
                      aria-label={`Remove filter ${filter.label}`}
                      onClick={() => onRemoveFilter(filter.key)}
                      className="rounded-full p-0.5 outline-none hover:bg-background/60 focus-visible:ring-2 focus-visible:ring-ring/50"
                    >
                      <X className="size-3" aria-hidden="true" />
                    </button>
                  ) : null}
                </Badge>
              ))}
            </div>
          ) : null}
        </div>
      ) : null}
    </section>
  );
}
