"use client";

import * as React from "react";
import { zodResolver } from "@hookform/resolvers/zod";
import { useForm } from "react-hook-form";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { PasswordInput } from "@/features/auth/components/password-input";
import { toApiError } from "@/lib/api-error";
import { changePassword } from "../api";
import {
  changePasswordSchema,
  type ChangePasswordInput,
  type ChangePasswordValues,
} from "../model";

export function ChangePasswordForm() {
  const [formError, setFormError] = React.useState<string | null>(null);
  const [success, setSuccess] = React.useState(false);

  const {
    register,
    handleSubmit,
    reset,
    formState: { errors, isSubmitting },
  } = useForm<ChangePasswordInput, unknown, ChangePasswordValues>({
    resolver: zodResolver(changePasswordSchema),
    defaultValues: {
      currentPassword: "",
      newPassword: "",
      confirmPassword: "",
    },
  });

  const onSubmit = handleSubmit(async (values) => {
    setFormError(null);
    setSuccess(false);
    try {
      await changePassword(values);
      reset();
      setSuccess(true);
      toast.success("Password updated");
    } catch (error) {
      const message =
        error instanceof Error && error.message.trim()
          ? error.message
          : toApiError(error).message || "Could not update your password.";
      setFormError(message);
      toast.error(message);
    }
  });

  return (
    <form onSubmit={onSubmit} noValidate className="space-y-4">
      {formError ? (
        <div
          role="alert"
          className="rounded-lg border border-destructive/30 bg-destructive/10 px-3 py-2 text-sm text-destructive"
        >
          {formError}
        </div>
      ) : null}
      {success ? (
        <p
          role="status"
          className="rounded-lg border border-green-600/30 bg-green-50 px-3 py-2 text-sm text-green-800 dark:bg-green-950/40 dark:text-green-300"
        >
          Password updated. Use your new password next time you sign in.
        </p>
      ) : null}

      <div className="space-y-2">
        <Label htmlFor="current-password">Current password</Label>
        <PasswordInput
          id="current-password"
          autoComplete="current-password"
          disabled={isSubmitting}
          aria-invalid={errors.currentPassword ? "true" : "false"}
          aria-describedby={
            errors.currentPassword ? "current-password-error" : undefined
          }
          {...register("currentPassword")}
        />
        {errors.currentPassword ? (
          <p
            id="current-password-error"
            className="text-sm text-destructive"
          >
            {errors.currentPassword.message}
          </p>
        ) : null}
      </div>

      <div className="space-y-2">
        <Label htmlFor="new-password">New password</Label>
        <PasswordInput
          id="new-password"
          autoComplete="new-password"
          disabled={isSubmitting}
          aria-invalid={errors.newPassword ? "true" : "false"}
          aria-describedby={
            errors.newPassword
              ? "new-password-error"
              : "new-password-hint"
          }
          {...register("newPassword")}
        />
        <p id="new-password-hint" className="text-xs text-muted-foreground">
          At least 8 characters, including a letter and a number.
        </p>
        {errors.newPassword ? (
          <p id="new-password-error" className="text-sm text-destructive">
            {errors.newPassword.message}
          </p>
        ) : null}
      </div>

      <div className="space-y-2">
        <Label htmlFor="confirm-new-password">Confirm new password</Label>
        <PasswordInput
          id="confirm-new-password"
          autoComplete="new-password"
          disabled={isSubmitting}
          aria-invalid={errors.confirmPassword ? "true" : "false"}
          aria-describedby={
            errors.confirmPassword
              ? "confirm-new-password-error"
              : undefined
          }
          {...register("confirmPassword")}
        />
        {errors.confirmPassword ? (
          <p
            id="confirm-new-password-error"
            className="text-sm text-destructive"
          >
            {errors.confirmPassword.message}
          </p>
        ) : null}
      </div>

      <Button type="submit" disabled={isSubmitting}>
        {isSubmitting ? "Updating..." : "Update password"}
      </Button>
    </form>
  );
}
