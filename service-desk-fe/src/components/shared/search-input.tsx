"use client";

import * as React from "react";
import { Search, X } from "lucide-react";
import { Input } from "@/components/ui/input";
import { useDebounce } from "@/hooks/use-debounce";
import { cn } from "@/lib/utils";

interface SearchInputProps {
  /** Accessible name; also used as the placeholder fallback. */
  label: string;
  value?: string;
  defaultValue?: string;
  onValueChange: (value: string) => void;
  /** Debounce window in milliseconds; clears are always immediate. */
  delay?: number;
  placeholder?: string;
  className?: string;
}

export function SearchInput({
  label,
  value,
  defaultValue = "",
  onValueChange,
  delay = 300,
  placeholder,
  className,
}: SearchInputProps) {
  const isControlled = value !== undefined;
  const [internal, setInternal] = React.useState(value ?? defaultValue);
  const current = isControlled ? value : internal;

  const debounced = useDebounce(current, delay);
  const lastEmitted = React.useRef(current);
  const onValueChangeRef = React.useRef(onValueChange);

  React.useEffect(() => {
    onValueChangeRef.current = onValueChange;
  }, [onValueChange]);

  React.useEffect(() => {
    if (debounced === lastEmitted.current) return;
    lastEmitted.current = debounced;
    onValueChangeRef.current(debounced);
  }, [debounced]);

  const handleChange = (event: React.ChangeEvent<HTMLInputElement>) => {
    if (!isControlled) setInternal(event.target.value);
  };

  const handleClear = () => {
    if (!isControlled) setInternal("");
    lastEmitted.current = "";
    onValueChangeRef.current("");
  };

  return (
    <div className={cn("relative w-full", className)}>
      <Search
        aria-hidden="true"
        className="pointer-events-none absolute top-1/2 left-2.5 size-4 -translate-y-1/2 text-muted-foreground"
      />
      <Input
        type="search"
        role="searchbox"
        aria-label={label}
        placeholder={placeholder ?? label}
        value={current}
        onChange={handleChange}
        className="pr-8 pl-8 [&::-webkit-search-cancel-button]:hidden"
      />
      {current ? (
        <button
          type="button"
          aria-label="Clear search"
          onClick={handleClear}
          className="absolute top-1/2 right-1.5 flex size-5 -translate-y-1/2 items-center justify-center rounded text-muted-foreground outline-none hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring/50"
        >
          <X className="size-3.5" aria-hidden="true" />
        </button>
      ) : null}
    </div>
  );
}
