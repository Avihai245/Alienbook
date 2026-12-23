import type { ReactNode } from "react";

/** Sign-in and onboarding pages have no shell. This lifts them above the fixed page background (z-0) in the root layout. */
export default function BareLayout({ children }: { children: ReactNode }) {
  return <div className="relative z-10">{children}</div>;
}
