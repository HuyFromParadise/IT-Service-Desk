"use client";

import * as React from "react";
import { Paperclip, Send, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { cn } from "@/lib/utils";

export interface CommentSubmission {
  body: string;
  attachments: File[];
}

interface CommentInputProps {
  onSubmit: (submission: CommentSubmission) => void | Promise<void>;
  placeholder?: string;
  submitLabel?: string;
  /** Maximum body length, mirrored by the API contract. */
  maxLength?: number;
  disabled?: boolean;
  className?: string;
}

export function CommentInput({
  onSubmit,
  placeholder = "Write a comment…",
  submitLabel = "Add comment",
  maxLength = 5000,
  disabled = false,
  className,
}: CommentInputProps) {
  const [body, setBody] = React.useState("");
  const [attachments, setAttachments] = React.useState<File[]>([]);
  const [submitting, setSubmitting] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);
  const fileInputRef = React.useRef<HTMLInputElement>(null);
  const canSubmit = body.trim().length > 0 && !submitting && !disabled;

  const submit = async () => {
    if (!canSubmit) return;
    setSubmitting(true);
    setError(null);

    try {
      await onSubmit({ body: body.trim(), attachments });
      setBody("");
      setAttachments([]);
    } catch (cause) {
      setError(
        cause instanceof Error && cause.message
          ? cause.message
          : "Could not add the comment. Try again.",
      );
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className={cn("space-y-2", className)}>
      <Textarea
        aria-label="Comment"
        placeholder={placeholder}
        value={body}
        maxLength={maxLength}
        disabled={disabled || submitting}
        rows={3}
        onChange={(event) => setBody(event.target.value)}
        onKeyDown={(event) => {
          if ((event.metaKey || event.ctrlKey) && event.key === "Enter") {
            event.preventDefault();
            void submit();
          }
        }}
      />

      {attachments.length > 0 ? (
        <ul className="flex flex-wrap gap-1.5">
          {attachments.map((file) => (
            <li
              key={`${file.name}-${file.lastModified}`}
              className="flex items-center gap-1 rounded-full border bg-muted/50 py-0.5 pr-1 pl-2 text-xs"
            >
              <Paperclip className="size-3" aria-hidden="true" />
              {file.name}
              <button
                type="button"
                aria-label={`Remove attachment ${file.name}`}
                onClick={() =>
                  setAttachments((current) =>
                    current.filter((item) => item !== file),
                  )
                }
                className="rounded-full p-0.5 outline-none hover:bg-background focus-visible:ring-2 focus-visible:ring-ring/50"
              >
                <X className="size-3" aria-hidden="true" />
              </button>
            </li>
          ))}
        </ul>
      ) : null}

      {error ? (
        <p role="alert" className="text-xs text-destructive">
          {error}
        </p>
      ) : null}

      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <input
            ref={fileInputRef}
            type="file"
            multiple
            aria-label="Attach files"
            className="sr-only"
            disabled={disabled || submitting}
            onChange={(event) => {
              if (event.target.files) {
                setAttachments((current) => [
                  ...current,
                  ...Array.from(event.target.files ?? []),
                ]);
              }
              event.target.value = "";
            }}
          />
          <Button
            type="button"
            variant="ghost"
            size="sm"
            disabled={disabled || submitting}
            onClick={() => fileInputRef.current?.click()}
          >
            <Paperclip aria-hidden="true" />
            Attach
          </Button>
          {body.length > maxLength * 0.9 ? (
            <span className="text-xs text-muted-foreground tabular-nums">
              {body.length}/{maxLength}
            </span>
          ) : null}
        </div>

        <Button
          type="button"
          size="sm"
          disabled={!canSubmit}
          onClick={() => void submit()}
        >
          <Send aria-hidden="true" />
          {submitLabel}
        </Button>
      </div>
    </div>
  );
}
