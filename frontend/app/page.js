/**
 * "/" has no content of its own: send visitors to the dashboard. The dashboard
 * redirects to /login if they are not signed in.
 */
import { redirect } from "next/navigation";

export default function HomePage() {
  redirect("/dashboard");
}
