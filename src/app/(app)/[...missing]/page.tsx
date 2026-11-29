import { notFound } from "next/navigation";

// Any URL no other route matches renders `(app)/not-found.tsx` inside the app shell (design M:2460-2468).
export default function Missing() {
  notFound();
}
