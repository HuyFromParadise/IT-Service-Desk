import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { getInitials } from "@/lib/format";
import { cn } from "@/lib/utils";

interface UserAvatarProps {
  name: string;
  src?: string | null;
  size?: "sm" | "default" | "lg";
  /** Set when the name is already visible beside the avatar. */
  decorative?: boolean;
  className?: string;
}

export function UserAvatar({
  name,
  src,
  size = "default",
  decorative = false,
  className,
}: UserAvatarProps) {
  const label = name.trim() || "Unknown user";

  return (
    <Avatar
      size={size}
      role={decorative ? undefined : "img"}
      aria-label={decorative ? undefined : label}
      aria-hidden={decorative ? "true" : undefined}
      className={cn(className)}
    >
      {src ? <AvatarImage src={src} alt="" /> : null}
      <AvatarFallback aria-hidden="true" className="text-foreground">
        {getInitials(name)}
      </AvatarFallback>
    </Avatar>
  );
}
