import type { Metadata } from "next";
import { InviteScreen } from "@/features/extras/invite/InviteScreen";
export const metadata: Metadata = { title: "Invite", robots: { index: false }, alternates: { canonical: "/invite" } };
export default function Invite() { return <InviteScreen />; }
