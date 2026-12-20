"use client";

import * as React from "react";
import { Search, X } from "lucide-react";
import { Input } from "@/components/ui/input";
import { useDebounce } from "@/hooks/use-debounce";
import { cn } from "@/lib/utils";

interface FilterSearchInputProps {
  label: string;
  value: string;
  placeholder?: string;
  onCommit: (value: string) => void;
  delay?: number;
  className?: string;
}

/**
 * Debounced search box that supports external value changes (URL-backed
 * filters, reset buttons) while keeping keystrokes responsive. Mirrors the
 * commit-on-blur/Enter pattern used by the admin ticket filters.
 */
export function FilterSearchInput({
  label,
  value,
  placeholder,
  onCommit,
  delay = 300,
  className,
}: FilterSearchInputProps) {
  const [draft, setDraft] = React.useState(value);
  const [previousValue, setPreviousValue] = React.useState(value);

  if (value !== previousValue) {
    setPreviousValue(value);
    setDraft(value);
  }

  const debounced = useDebounce(draft, delay);
  const onCommitRef = React.useRef(onCommit);
  const committedRef = React.useRef(value);

  React.useEffect(() => {
    onCommitRef.current = onCommit;
  }, [onCommit]);

  React.useEffect(() => {
    if (value === draft) committedRef.current = value;
  }, [value, draft]);

  React.useEffect(() => {
    if (debounced === committedRef.current) return;
    committedRef.current = debounced;
    onCommitRef.current(debounced);
  }, [debounced]);

  const commitNow = () => {
    if (committedRef.current === draft) return;
    committedRef.current = draft;
    onCommit(draft);
  };

  const clear = () => {
    committedRef.current = "";
    setDraft("");
    onCommit("");
  };

  return (
    <div className={cn("relative w-full", className)}>
      <Search
        aria-hidden="true"
        className="pointer-events-none absolute top-1/2 left-2.5 size-4 -translate-y-1/2 text-muted-foreground"
      />
      <Input
        type="search"
        aria-label={label}
        placeholder={placeholder ?? label}
        value={draft}
        onChange={(event) => setDraft(event.target.value)}
        onBlur={commitNow}
        onKeyDown={(event) => {
          if (event.key === "Enter") {
            event.preventDefault();
            commitNow();
          }
        }}
        className="pr-8 pl-8 [&::-webkit-search-cancel-button]:hidden"
      />
      {draft ? (
        <button
          type="button"
          aria-label={`Clear ${label.toLowerCase()}`}
          onClick={clear}
          className="absolute top-1/2 right-1.5 flex size-5 -translate-y-1/2 items-center justify-center rounded text-muted-foreground outline-none hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring/50"
        >
          <X className="size-3.5" aria-hidden="true" />
        </button>
      ) : null}
    </div>
  );
}
