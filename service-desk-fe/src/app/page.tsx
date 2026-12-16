import { redirect } from "next/navigation";

/**
 * Entry point. Day 3 replaces this with role-aware routing once the session
 * layer exists; until then every visitor goes to the login screen.
 */
export default function Home() {
  redirect("/login");
}
