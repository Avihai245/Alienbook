import type { ReactNode } from "react";
import { BusinessShell } from "@/features/business/BusinessShell";
export default function BusinessLayout({ children }: { children: ReactNode }) { return <BusinessShell>{children}</BusinessShell>; }
