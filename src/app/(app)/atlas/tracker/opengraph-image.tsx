import { TRACKER, countries } from "@/features/atlas/tracker";
import { OG_SIZE, OG_TYPE, ogCard } from "@/features/share/og";

export const alt = "The Disclosure Tracker on Alienbook";
export const size = OG_SIZE;
export const contentType = OG_TYPE;
export const revalidate = 86400;

export default async function Image() {
  const nations = countries().filter((c) => c.name !== "United Nations").length;
  const active = TRACKER.filter((r) => r.status === "active").length;
  return ogCard({
    eyebrow: "The Record · Disclosure Tracker",
    title: "Every government UFO program, worldwide",
    summary: `${TRACKER.length} programs, agencies, inquiries, hearings, laws and releases in ${nations} countries and at the UN, from Project Sign in 1947 to PURSUE.`,
    footer: `${active} active now · each entry links its source`,
  });
}
