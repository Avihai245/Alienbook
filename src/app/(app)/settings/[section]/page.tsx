import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { AccountSettings } from "@/features/settings/AccountSettings";
import { SecuritySettings } from "@/features/settings/SecuritySettings";
import { PrivacySettings } from "@/features/settings/PrivacySettings";
import { BlockedSettings } from "@/features/settings/BlockedSettings";
import { NotificationSettings } from "@/features/settings/NotificationSettings";
import { DisplaySettings } from "@/features/settings/DisplaySettings";
import { InterestsSettings } from "@/features/interests/InterestsSettings";
import { DataSettings } from "@/features/settings/DataSettings";

const SECTIONS = {
  account: { title: "Account", C: AccountSettings },
  security: { title: "Two-factor authentication", C: SecuritySettings },
  privacy: { title: "Privacy and safety", C: PrivacySettings },
  blocked: { title: "Mute and block", C: BlockedSettings },
  notifications: { title: "Notification settings", C: NotificationSettings },
  display: { title: "Display", C: DisplaySettings },
  interests: { title: "Your interests", C: InterestsSettings },
  data: { title: "Your data", C: DataSettings },
} as const;
type Props = { params: Promise<{ section: string }> };

export const dynamicParams = false;
export function generateStaticParams() { return Object.keys(SECTIONS).map((section) => ({ section })); }
export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const s = SECTIONS[(await params).section as keyof typeof SECTIONS];
  return { title: s ? `${s.title} · Settings` : "Settings", robots: { index: false } };
}
export default async function SettingsSection({ params }: Props) {
  const s = SECTIONS[(await params).section as keyof typeof SECTIONS];
  if (!s) notFound();
  return <s.C />;
}
