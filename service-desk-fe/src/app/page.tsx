import { redirect } from "next/navigation";

/**
 * Fallback entry point. `src/proxy.ts` normally routes `/` to the active
 * role's dashboard (or `/login` when signed out) before this page renders.
 */
export default function Home() {
  redirect("/login");
}
