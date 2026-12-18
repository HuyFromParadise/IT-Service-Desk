"use client";

import * as React from "react";
import { FileText, Upload, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

interface UploadItem {
  id: string;
  file: File;
}

interface FileUploaderProps {
  /** Accepted extensions (`.pdf`) or MIME types (`image/*`). Empty accepts all. */
  accept?: readonly string[];
  maxSizeMb?: number;
  maxFiles?: number;
  /** Progress keyed by file name, 0–100. */
  progress?: Record<string, number>;
  onFilesChange?: (files: File[]) => void;
  disabled?: boolean;
  className?: string;
}

const DEFAULT_MAX_FILES = 5;

function isAllowedType(file: File, accept: readonly string[]): boolean {
  if (accept.length === 0) return true;

  const name = file.name.toLowerCase();
  const mime = file.type.toLowerCase();

  return accept.some((rule) => {
    const normalized = rule.trim().toLowerCase();
    if (normalized.startsWith(".")) return name.endsWith(normalized);
    if (normalized.endsWith("/*")) {
      return mime.startsWith(normalized.slice(0, -1));
    }
    return mime === normalized;
  });
}

function formatSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${Math.round(bytes / 1024)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

let fallbackId = 0;

function nextId(): string {
  if (typeof crypto !== "undefined" && "randomUUID" in crypto) {
    try {
      return crypto.randomUUID();
    } catch {
      /* fall through for non-secure contexts */
    }
  }
  fallbackId += 1;
  return `upload-${fallbackId}`;
}

export function FileUploader({
  accept = [],
  maxSizeMb = 10,
  maxFiles = DEFAULT_MAX_FILES,
  progress,
  onFilesChange,
  disabled = false,
  className,
}: FileUploaderProps) {
  const inputId = React.useId();
  const inputRef = React.useRef<HTMLInputElement>(null);
  const [items, setItems] = React.useState<UploadItem[]>([]);
  const [errors, setErrors] = React.useState<string[]>([]);
  const [dragging, setDragging] = React.useState(false);

  const publish = (next: UploadItem[]) => {
    setItems(next);
    onFilesChange?.(next.map((item) => item.file));
  };

  const addFiles = (files: FileList | File[]) => {
    const incoming = Array.from(files);
    const nextErrors: string[] = [];
    const accepted: UploadItem[] = [];
    const maxBytes = maxSizeMb * 1024 * 1024;

    for (const file of incoming) {
      if (!isAllowedType(file, accept)) {
        nextErrors.push(`${file.name} is not an allowed file type.`);
        continue;
      }
      if (file.size > maxBytes) {
        nextErrors.push(`${file.name} exceeds the ${maxSizeMb} MB limit.`);
        continue;
      }
      accepted.push({ id: nextId(), file });
    }

    const room = Math.max(0, maxFiles - items.length);
    if (accepted.length > room) {
      nextErrors.push(`You can attach up to ${maxFiles} files.`);
    }

    setErrors(nextErrors);

    if (accepted.length > 0 && room > 0) {
      publish([...items, ...accepted.slice(0, room)]);
    }
  };

  const remove = (id: string) => {
    publish(items.filter((item) => item.id !== id));
    setErrors([]);
  };

  return (
    <div className={cn("space-y-2", className)}>
      <div
        data-testid="file-dropzone"
        onDragOver={(event) => {
          if (disabled) return;
          event.preventDefault();
          setDragging(true);
        }}
        onDragLeave={() => setDragging(false)}
        onDrop={(event) => {
          if (disabled) return;
          event.preventDefault();
          setDragging(false);
          addFiles(event.dataTransfer.files);
        }}
        className={cn(
          "flex flex-col items-center gap-2 rounded-lg border border-dashed px-4 py-6 text-center text-sm transition-colors",
          dragging ? "border-ring bg-muted/60" : "border-border",
          disabled && "pointer-events-none opacity-50",
        )}
      >
        <Upload className="size-5 text-muted-foreground" aria-hidden="true" />
        <p className="text-muted-foreground">
          Drag and drop files here, or{" "}
          <Button
            type="button"
            variant="link"
            size="xs"
            className="h-auto p-0"
            disabled={disabled}
            onClick={() => inputRef.current?.click()}
          >
            browse
          </Button>
        </p>
        <p className="text-xs text-muted-foreground">
          {accept.length > 0 ? accept.join(", ") : "Any file type"} · up to{" "}
          {maxSizeMb} MB
        </p>
        <input
          ref={inputRef}
          id={inputId}
          type="file"
          multiple={maxFiles > 1}
          accept={accept.join(",")}
          aria-label="Upload files"
          disabled={disabled}
          className="sr-only"
          onChange={(event) => {
            if (event.target.files) addFiles(event.target.files);
            event.target.value = "";
          }}
        />
      </div>

      {errors.length > 0 ? (
        <div role="alert" className="space-y-0.5 text-xs text-destructive">
          {errors.map((message) => (
            <p key={message}>{message}</p>
          ))}
        </div>
      ) : null}

      {items.length > 0 ? (
        <ul className="space-y-1.5">
          {items.map(({ id, file }) => {
            const value = progress?.[file.name];
            return (
              <li
                key={id}
                className="flex items-center gap-2 rounded-md border px-2.5 py-1.5 text-sm"
              >
                <FileText
                  className="size-4 shrink-0 text-muted-foreground"
                  aria-hidden="true"
                />
                <div className="min-w-0 flex-1">
                  <p className="truncate">{file.name}</p>
                  <p className="text-xs text-muted-foreground">
                    {formatSize(file.size)}
                  </p>
                  {typeof value === "number" ? (
                    <div
                      role="progressbar"
                      aria-label={`Uploading ${file.name}`}
                      aria-valuemin={0}
                      aria-valuemax={100}
                      aria-valuenow={value}
                      className="mt-1 h-1 overflow-hidden rounded-full bg-muted"
                    >
                      <div
                        className="h-full bg-primary transition-[width]"
                        style={{ width: `${clamp(value)}%` }}
                      />
                    </div>
                  ) : null}
                </div>
                <Button
                  type="button"
                  variant="ghost"
                  size="icon-xs"
                  aria-label={`Remove ${file.name}`}
                  disabled={disabled}
                  onClick={() => remove(id)}
                >
                  <X aria-hidden="true" />
                </Button>
              </li>
            );
          })}
        </ul>
      ) : null}
    </div>
  );
}

function clamp(value: number): number {
  return Math.min(100, Math.max(0, value));
}
