import { describe, expect, it } from "vitest";
import { cn } from "./utils";

describe("cn", () => {
  it("resolves conflicting Tailwind classes in favor of the last one", () => {
    expect(cn("p-2", "p-4")).toBe("p-4");
    expect(cn("text-red-500", "text-blue-500")).toBe("text-blue-500");
  });

  it("keeps non-conflicting classes", () => {
    expect(cn("p-2", "text-sm")).toBe("p-2 text-sm");
  });

  it("drops falsy and conditional values", () => {
    const isActive = false;
    expect(cn("p-2", isActive && "hidden", undefined, null, "font-bold")).toBe(
      "p-2 font-bold",
    );
  });
});
