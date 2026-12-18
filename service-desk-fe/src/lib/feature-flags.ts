export type FeatureFlag = "ticketFeedback";

/**
 * Client-side feature flags. Resolution feedback has no backend endpoint yet,
 * so it stays hidden unless explicitly enabled for demos/tests.
 */
export function isFeatureEnabled(flag: FeatureFlag): boolean {
  switch (flag) {
    case "ticketFeedback":
      return process.env.NEXT_PUBLIC_FEATURE_TICKET_FEEDBACK === "true";
  }
}
