import type { ReactNode } from "react";

// Pages without the app shell (sign-in, email links, password reset, profile setup). The root layout paints a fixed
// background at z-0; without a layer of their own these pages sat behind it and showed as a black screen.
export default function BareLayout({ children }: { children: ReactNode }) {
  return <div className="relative z-10">{children}</div>;
}
