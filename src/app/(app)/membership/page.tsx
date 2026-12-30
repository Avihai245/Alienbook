import type { Metadata } from "next";
import { MembershipScreen } from "@/features/membership/MembershipScreen";
export const metadata: Metadata = { title: "Membership", description: "Get the verified check and higher limits on Alienbook: more Ali, longer posts and more reach. Compare Plus, Premium and Authority.", alternates: { canonical: "/membership" } };
export default function Membership() { return <MembershipScreen />; }
