import { afterEach, describe, expect, it, vi } from "vitest";
import { isFeatureEnabled } from "./feature-flags";

describe("isFeatureEnabled", () => {
  afterEach(() => {
    vi.unstubAllEnvs();
  });

  it("keeps resolution feedback disabled unless the env flag is explicitly true", () => {
    expect(isFeatureEnabled("ticketFeedback")).toBe(false);

    vi.stubEnv("NEXT_PUBLIC_FEATURE_TICKET_FEEDBACK", "true");
    expect(isFeatureEnabled("ticketFeedback")).toBe(true);

    vi.stubEnv("NEXT_PUBLIC_FEATURE_TICKET_FEEDBACK", "false");
    expect(isFeatureEnabled("ticketFeedback")).toBe(false);
  });
});
