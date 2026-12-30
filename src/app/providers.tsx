"use client";
import type { ReactNode } from "react";
import { AuthProvider } from "@/features/auth/AuthProvider";
import { Toaster } from "@/components/ui/toast";
import { SoundDock } from "@/features/creative/SoundDock";
import { ErrorReporter } from "@/features/monitoring/ErrorReporter";
import { StaffPass } from "@/features/admin/StaffPass";

export function Providers({ children }: { children: ReactNode }) {
  return (
    <AuthProvider>
      {children}
      <SoundDock />
      <ErrorReporter />
      <StaffPass />
      <Toaster />
    </AuthProvider>
  );
}
