import { AppShell } from "@/components/shell/AppShell";
import { NotFoundBody } from "./(app)/not-found-body";

// Fallback for notFound() outside the (app) group. It still renders inside the shell, above the
// fixed background layer of the root layout. Unmatched URLs go through `(app)/[...missing]`.
export default function NotFound() {
  return <AppShell><NotFoundBody /></AppShell>;
}
