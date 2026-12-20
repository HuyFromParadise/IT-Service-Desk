"use client";

import * as React from "react";
import { useRouter } from "next/navigation";

export interface UnsavedChangesGuard {
  /** Internal href waiting for the user to confirm leaving, if any. */
  pendingHref: string | null;
  /** Navigate to the pending href and clear the confirmation. */
  leave: () => void;
  /** Stay on the current page and clear the confirmation. */
  stay: () => void;
}

/**
 * Protects dirty forms from accidental navigation:
 * - native beforeunload prompt for tab close, reload and typed URLs;
 * - in-app confirmation for internal link clicks (capture phase so Next
 *   `<Link>` handlers do not run first).
 *
 * Known limitation: Next.js App Router does not expose a route-change blocker,
 * so browser Back/Forward and programmatic `router.push` calls are not
 * intercepted by this hook. Keep critical editors as dialogs or route users
 * through links where data loss must be prevented.
 */
export function useUnsavedChangesGuard(dirty: boolean): UnsavedChangesGuard {
  const router = useRouter();
  const [pendingHref, setPendingHref] = React.useState<string | null>(null);

  React.useEffect(() => {
    if (!dirty) return;

    const handleBeforeUnload = (event: BeforeUnloadEvent) => {
      event.preventDefault();
      event.returnValue = "";
    };

    window.addEventListener("beforeunload", handleBeforeUnload);
    return () => window.removeEventListener("beforeunload", handleBeforeUnload);
  }, [dirty]);

  React.useEffect(() => {
    if (!dirty) return;

    const handleClick = (event: MouseEvent) => {
      if (
        event.defaultPrevented ||
        event.button !== 0 ||
        event.metaKey ||
        event.ctrlKey ||
        event.shiftKey ||
        event.altKey
      ) {
        return;
      }

      const target = event.target;
      if (!(target instanceof Element)) return;
      const anchor = target.closest("a[href]");
      if (!(anchor instanceof HTMLAnchorElement)) return;
      if (anchor.hasAttribute("download")) return;
      if (anchor.target && anchor.target !== "_self") return;

      const rawHref = anchor.getAttribute("href");
      if (!rawHref || rawHref.startsWith("#")) return;

      let url: URL;
      try {
        url = new URL(anchor.href, window.location.href);
      } catch {
        return;
      }
      if (url.origin !== window.location.origin) return;
      if (
        url.pathname === window.location.pathname &&
        url.search === window.location.search
      ) {
        return;
      }

      event.preventDefault();
      event.stopPropagation();
      setPendingHref(`${url.pathname}${url.search}${url.hash}`);
    };

    document.addEventListener("click", handleClick, true);
    return () => document.removeEventListener("click", handleClick, true);
  }, [dirty]);

  const stay = React.useCallback(() => {
    setPendingHref(null);
  }, []);

  const leave = React.useCallback(() => {
    const href = pendingHref;
    setPendingHref(null);
    if (href) router.push(href);
  }, [pendingHref, router]);

  return {
    pendingHref: dirty ? pendingHref : null,
    leave,
    stay,
  };
}
