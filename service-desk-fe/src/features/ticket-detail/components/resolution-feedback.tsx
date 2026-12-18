"use client";

import * as React from "react";
import { Star } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { cn } from "@/lib/utils";

const RATINGS = [1, 2, 3, 4, 5] as const;

/**
 * Local-only resolution feedback. No backend endpoint exists yet, so the
 * panel is gated behind a feature flag and never sends network requests.
 */
export function ResolutionFeedbackPanel() {
  const [rating, setRating] = React.useState<number | null>(null);
  const [resolved, setResolved] = React.useState<"yes" | "no" | "">("");
  const [comment, setComment] = React.useState("");
  const [submitted, setSubmitted] = React.useState(false);

  return (
    <section
      aria-labelledby="resolution-feedback-heading"
      className="space-y-3 rounded-xl border p-4"
    >
      <h2 id="resolution-feedback-heading" className="font-semibold">
        Resolution Feedback
      </h2>

      {submitted ? (
        <p role="status" className="text-sm text-muted-foreground">
          Thank you for your feedback.
        </p>
      ) : (
        <div className="space-y-3">
          <fieldset className="space-y-2">
            <legend className="text-sm font-medium">
              Was your issue resolved?
            </legend>
            <div className="flex flex-wrap gap-4">
              <label className="flex items-center gap-2 text-sm">
                <input
                  type="radio"
                  name="resolution-feedback-resolved"
                  value="yes"
                  checked={resolved === "yes"}
                  onChange={() => setResolved("yes")}
                  className="size-4 accent-primary"
                />
                Yes
              </label>
              <label className="flex items-center gap-2 text-sm">
                <input
                  type="radio"
                  name="resolution-feedback-resolved"
                  value="no"
                  checked={resolved === "no"}
                  onChange={() => setResolved("no")}
                  className="size-4 accent-primary"
                />
                No
              </label>
            </div>
          </fieldset>

          <div
            role="group"
            aria-label="Rating"
            className="flex flex-wrap items-center gap-1"
          >
            {RATINGS.map((value) => (
              <Button
                key={value}
                type="button"
                size="icon-sm"
                variant="ghost"
                aria-label={`${value} stars`}
                aria-pressed={rating === value}
                onClick={() => setRating(value)}
              >
                <Star
                  aria-hidden="true"
                  className={cn(
                    rating !== null && value <= rating
                      ? "fill-current text-amber-500"
                      : "text-muted-foreground",
                  )}
                />
              </Button>
            ))}
          </div>

          <div className="space-y-2">
            <Label htmlFor="resolution-feedback-comment">
              Feedback comment
            </Label>
            <Textarea
              id="resolution-feedback-comment"
              value={comment}
              rows={2}
              onChange={(event) => setComment(event.target.value)}
            />
          </div>

          <Button
            type="button"
            disabled={rating === null}
            onClick={() => setSubmitted(true)}
          >
            Submit Feedback
          </Button>
        </div>
      )}
    </section>
  );
}
