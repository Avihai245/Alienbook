import type { ReactNode } from "react";
import { AppShell } from "@/components/shell/AppShell";
import { ListenDock } from "@/features/listen/ListenDock";

export default function AppLayout({ children }: { children: ReactNode }) {
  return <AppShell>{children}<ListenDock /></AppShell>;
}
