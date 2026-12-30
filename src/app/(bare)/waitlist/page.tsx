import type { Metadata } from "next";
import { WaitlistPage } from "@/features/waitlist/WaitlistPage";

const title = "Join the waitlist", description = "In 1947, the world looked up. Now, something is looking back. Alienbook is the social network for everyone, from Earth to the farthest star. Opening soon.";
export const metadata: Metadata = {
  title, description, alternates: { canonical: "/waitlist" },
  openGraph: { title: "Alienbook is opening soon", description, url: "/waitlist", images: [{ url: "/og.jpg", width: 1200, height: 630 }] },
  twitter: { card: "summary_large_image", title: "Alienbook is opening soon", description, images: ["/og.jpg"] },
};

export default function Waitlist() { return <WaitlistPage />; }
