import type { Metadata } from "next";
import { SettingsHome } from "@/features/settings/SettingsHome";
export const metadata: Metadata = { title: "Settings", robots: { index: false } };
export default function SettingsPage() { return <SettingsHome />; }
