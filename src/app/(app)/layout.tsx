import type { ReactNode } from "react";
import { OnboardingGate } from "@/features/auth/OnboardingGate";
import { AppShell } from "@/components/shell/AppShell";

export default function AppLayout({ children }: { children: ReactNode }) {
  return <AppShell><OnboardingGate />{children}</AppShell>;
}
