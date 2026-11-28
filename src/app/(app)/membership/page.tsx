import type { Metadata } from "next";
import { MembershipScreen } from "@/features/extras/membership/MembershipScreen";
export const metadata: Metadata = { title: "Premium", description: "Alienbook membership plans. Coming soon.", alternates: { canonical: "/membership" } };
export default function Membership() { return <MembershipScreen />; }
