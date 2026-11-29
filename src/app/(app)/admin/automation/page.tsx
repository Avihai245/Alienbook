import type { Metadata } from "next";
import { AutomationView } from "@/features/admin/AutomationView";
export const metadata: Metadata = { title: "Demo & automation" };
export default function AdminAutomationPage() { return <AutomationView />; }
