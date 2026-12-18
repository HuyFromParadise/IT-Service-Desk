"use client";

import * as React from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { zodResolver } from "@hookform/resolvers/zod";
import { useForm } from "react-hook-form";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { ErrorState, LoadingState, UserAvatar } from "@/components/shared";
import { toApiError } from "@/lib/api-error";
import { useAuthStore } from "@/stores/auth-store";
import type { UserDetailResponse } from "@/types/api";
import { getProfile, updateProfile } from "../api";
import { avatarKey, phoneKey } from "../keys";
import {
  getAccountStatusLabel,
  getEmployeeCode,
  getProfileRoleLabel,
  profileUpdateSchema,
  validateAvatarFile,
  type ProfileUpdateInput,
  type ProfileUpdateValues,
} from "../model";
import { useStoredPreference } from "../use-stored-preference";
import { ChangePasswordForm } from "./change-password-form";

export const profileQueryKey = (userId: number) =>
  ["profile", userId] as const;

interface ProfileDetailsFormProps {
  profile: UserDetailResponse;
}

function ProfileDetailsForm({ profile }: ProfileDetailsFormProps) {
  const queryClient = useQueryClient();
  const [formError, setFormError] = React.useState<string | null>(null);
  const [storedPhone, setStoredPhone] = useStoredPreference(
    phoneKey(profile.id),
    "",
  );

  const {
    register,
    handleSubmit,
    reset,
    formState: { errors, isSubmitting },
  } = useForm<ProfileUpdateInput, unknown, ProfileUpdateValues>({
    resolver: zodResolver(profileUpdateSchema),
    defaultValues: {
      fullName: profile.fullName,
      phone: storedPhone,
    },
  });

  const onSubmit = handleSubmit(async (values) => {
    setFormError(null);
    try {
      const updated = await updateProfile(profile.id, {
        fullName: values.fullName,
        email: profile.email,
        departmentId: profile.departmentId,
      });
      setStoredPhone(values.phone);
      reset({ fullName: updated.fullName, phone: values.phone });

      const { user, activeRole, setUser } = useAuthStore.getState();
      if (user) {
        setUser(
          {
            ...user,
            fullName: updated.fullName,
            email: updated.email,
          },
          activeRole,
        );
      }
      queryClient.setQueryData(profileQueryKey(profile.id), updated);
      toast.success("Profile updated");
    } catch (error) {
      const message =
        error instanceof Error && error.message.trim()
          ? error.message
          : toApiError(error).message || "Could not update your profile.";
      setFormError(message);
      toast.error(message);
    }
  });

  const readOnlyField = (
    id: string,
    label: string,
    value: string,
  ) => (
    <div className="space-y-2">
      <Label htmlFor={id}>{label}</Label>
      <Input id={id} value={value} readOnly disabled />
    </div>
  );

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

      <div className="grid gap-4 sm:grid-cols-2">
        <div className="space-y-2">
          <Label htmlFor="profile-full-name">Full Name</Label>
          <Input
            id="profile-full-name"
            autoComplete="name"
            disabled={isSubmitting}
            aria-invalid={errors.fullName ? "true" : "false"}
            aria-describedby={
              errors.fullName ? "profile-full-name-error" : undefined
            }
            {...register("fullName")}
          />
          {errors.fullName ? (
            <p
              id="profile-full-name-error"
              className="text-sm text-destructive"
            >
              {errors.fullName.message}
            </p>
          ) : null}
        </div>

        <div className="space-y-2">
          <Label htmlFor="profile-phone">Phone Number</Label>
          <Input
            id="profile-phone"
            type="tel"
            autoComplete="tel"
            disabled={isSubmitting}
            aria-invalid={errors.phone ? "true" : "false"}
            aria-describedby={
              errors.phone ? "profile-phone-error" : "profile-phone-hint"
            }
            {...register("phone")}
          />
          <p id="profile-phone-hint" className="text-xs text-muted-foreground">
            Saved in this browser for now; contact details are not yet synced
            with the server.
          </p>
          {errors.phone ? (
            <p id="profile-phone-error" className="text-sm text-destructive">
              {errors.phone.message}
            </p>
          ) : null}
        </div>

        <div className="space-y-2">
          <Label htmlFor="profile-email">Email</Label>
          <Input
            id="profile-email"
            type="email"
            value={profile.email}
            readOnly
            disabled
          />
        </div>

        {readOnlyField(
          "profile-employee-code",
          "Employee Code",
          getEmployeeCode(profile.id),
        )}

        <div className="space-y-2">
          <Label htmlFor="profile-department">Department</Label>
          <Input
            id="profile-department"
            value={profile.departmentName ?? "Unassigned"}
            readOnly
            disabled
          />
        </div>

        <div className="space-y-2">
          <Label htmlFor="profile-role">Role</Label>
          <Input
            id="profile-role"
            value={getProfileRoleLabel(profile.roles)}
            readOnly
            disabled
          />
        </div>

        <div className="space-y-2">
          <Label htmlFor="profile-status">Account Status</Label>
          <Input
            id="profile-status"
            value={getAccountStatusLabel(profile.status)}
            readOnly
            disabled
          />
        </div>
      </div>

      <p className="text-xs text-muted-foreground">
        Email, employee code, department, role and account status are managed
        by your administrator.
      </p>

      <Button type="submit" disabled={isSubmitting}>
        {isSubmitting ? "Saving..." : "Save changes"}
      </Button>
    </form>
  );
}

interface ProfileAvatarProps {
  userId: number;
  name: string;
}

function ProfileAvatar({ userId, name }: ProfileAvatarProps) {
  const [avatar, setAvatar] = useStoredPreference(avatarKey(userId), "");
  const [avatarError, setAvatarError] = React.useState<string | null>(null);
  const inputRef = React.useRef<HTMLInputElement>(null);

  const onFileChange = (event: React.ChangeEvent<HTMLInputElement>) => {
    setAvatarError(null);
    const file = event.target.files?.[0];
    event.target.value = "";
    if (!file) return;

    const validation = validateAvatarFile(file);
    if (validation) {
      setAvatarError(validation);
      return;
    }

    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === "string") setAvatar(reader.result);
    };
    reader.onerror = () => {
      setAvatarError("Could not read that image. Please try another file.");
    };
    reader.readAsDataURL(file);
  };

  return (
    <div className="flex flex-col gap-3">
      <div className="flex flex-wrap items-center gap-4">
        <UserAvatar name={name} src={avatar || null} size="lg" />
        <div className="flex flex-wrap items-center gap-2">
          <input
            ref={inputRef}
            id="profile-avatar-upload"
            type="file"
            accept="image/png,image/jpeg,image/webp"
            className="sr-only"
            aria-label="Upload avatar"
            onChange={onFileChange}
          />
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => inputRef.current?.click()}
          >
            Upload avatar
          </Button>
          {avatar ? (
            <Button
              type="button"
              variant="ghost"
              size="sm"
              onClick={() => {
                setAvatarError(null);
                setAvatar(null);
              }}
            >
              Remove avatar
            </Button>
          ) : null}
        </div>
      </div>
      {avatarError ? (
        <p role="alert" className="text-sm text-destructive">
          {avatarError}
        </p>
      ) : null}
      <p className="text-xs text-muted-foreground">
        PNG, JPG or WebP up to 2 MB. Stored in this browser until avatar
        storage is available on the server.
      </p>
    </div>
  );
}

interface ProfileViewProps {
  /** Role-specific ticket statistics section. */
  stats?: React.ReactNode;
}

export function ProfileView({ stats }: ProfileViewProps) {
  const user = useAuthStore((state) => state.user);
  const userId = user?.id ?? 0;

  const profileQuery = useQuery({
    queryKey: profileQueryKey(userId),
    queryFn: () => getProfile(userId),
    enabled: userId > 0,
  });

  if (!user || userId <= 0) {
    return (
      <ErrorState
        title="Profile unavailable"
        description="We could not determine which account is signed in. Please sign in again."
      />
    );
  }

  if (profileQuery.isPending) {
    return <LoadingState label="Loading profile" rows={5} />;
  }

  if (profileQuery.isError) {
    const error = profileQuery.error;
    return (
      <ErrorState
        title="Could not load profile"
        description={
          error instanceof Error && error.message.trim()
            ? error.message
            : toApiError(error).message
        }
        onRetry={() => void profileQuery.refetch()}
      />
    );
  }

  const profile = profileQuery.data;

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">My Profile</h1>
        <p className="text-sm text-muted-foreground">
          View your account details and keep your profile information up to
          date.
        </p>
      </div>

      <section
        aria-label="Profile Details"
        className="space-y-6 rounded-xl bg-card p-4 ring-1 ring-foreground/10 sm:p-6"
      >
        <ProfileAvatar userId={profile.id} name={profile.fullName} />
        <ProfileDetailsForm profile={profile} />
      </section>

      {stats}

      <section
        aria-label="Change Password"
        className="space-y-4 rounded-xl bg-card p-4 ring-1 ring-foreground/10 sm:p-6"
      >
        <div>
          <h2 className="text-lg font-semibold">Change Password</h2>
          <p className="text-sm text-muted-foreground">
            Choose a new password for your account.
          </p>
        </div>
        <div className="max-w-md">
          <ChangePasswordForm />
        </div>
      </section>
    </div>
  );
}
