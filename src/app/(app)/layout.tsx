import type { ReactNode } from "react";
import { OnboardingGate } from "@/features/auth/OnboardingGate";
import { AppShell } from "@/components/shell/AppShell";
import { ListenDock } from "@/features/listen/ListenDock";

export default function AppLayout({ children }: { children: ReactNode }) {
  return <AppShell><OnboardingGate />{children}<ListenDock /></AppShell>;
}
