import type { Metadata } from "next";
import type { ReactNode } from "react";
import { AdminShell } from "@/features/admin/AdminShell";

// Staff console. Access is decided by the database (admin_session / admin_* RPCs); the shell only
// renders what those return. Never indexed (also sent as X-Robots-Tag by next.config.ts).
export const metadata: Metadata = {
  title: { default: "Admin", template: "%s · Admin | Alienbook" },
  robots: { index: false, follow: false, nocache: true, googleBot: { index: false, follow: false } },
};

export default function AdminLayout({ children }: { children: ReactNode }) {
  return <AdminShell>{children}</AdminShell>;
}
