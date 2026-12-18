import { afterEach, describe, expect, it, vi } from "vitest";
import { triggerBlobDownload } from "./download";

describe("triggerBlobDownload", () => {
  afterEach(() => {
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
  });

  it("creates a temporary object URL, clicks a hidden anchor and revokes the URL", () => {
    const createObjectURL = vi.fn(() => "blob:https://app.local/123");
    const revokeObjectURL = vi.fn();
    vi.stubGlobal("URL", {
      ...URL,
      createObjectURL,
      revokeObjectURL,
    });
    const click = vi.spyOn(HTMLAnchorElement.prototype, "click").mockImplementation(
      () => {},
    );

    const blob = new Blob(["hello"], { type: "text/plain" });
    triggerBlobDownload(blob, "vpn-logs.txt");

    expect(createObjectURL).toHaveBeenCalledWith(blob);
    expect(click).toHaveBeenCalledTimes(1);
    const anchor = click.mock.instances[0] as unknown as HTMLAnchorElement;
    expect(anchor.download).toBe("vpn-logs.txt");
    expect(anchor.href).toBe("blob:https://app.local/123");
    expect(anchor.rel).toContain("noopener");
    expect(anchor.isConnected).toBe(false);
    expect(revokeObjectURL).toHaveBeenCalledWith("blob:https://app.local/123");
  });
});
