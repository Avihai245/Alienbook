"use client";
import type { ReactNode } from "react";
import { AuthProvider } from "@/features/auth/AuthProvider";
import { Toaster } from "@/components/ui/toast";
import { SoundDock } from "@/features/creative/SoundDock";
import { ErrorReporter } from "@/features/monitoring/ErrorReporter";
import { StaffPass } from "@/features/admin/StaffPass";
import { NeuroLayer } from "@/features/neuro/NeuroLayer";

export function Providers({ children }: { children: ReactNode }) {
  return (
    <AuthProvider>
      {children}
      <SoundDock />
      <ErrorReporter />
      <StaffPass />
      <NeuroLayer />
      <Toaster />
    </AuthProvider>
  );
}
