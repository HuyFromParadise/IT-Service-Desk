export function phoneKey(userId: number): string {
  return `sd:profile:${userId}:phone`;
}

export function avatarKey(userId: number): string {
  return `sd:profile:${userId}:avatar`;
}

export function preferencesKey(userId: number): string {
  return `sd:account:${userId}:preferences`;
}

export function timezoneKey(userId: number): string {
  return `sd:account:${userId}:timezone`;
}
