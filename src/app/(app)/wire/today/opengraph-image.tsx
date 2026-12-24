import { todaysEdition } from "@/features/edition/edition";
import { OG_SIZE, OG_TYPE, ogCard } from "@/features/share/og";

export const alt = "The Daily Brief from Alienbook";
export const size = OG_SIZE;
export const contentType = OG_TYPE;
export const revalidate = 900;

export default async function Image() {
  const e = await todaysEdition();
  const date = e.date.toLocaleDateString("en-GB", { weekday: "long", day: "numeric", month: "long", timeZone: "UTC" });
  return ogCard({
    eyebrow: `The Daily Brief · No. ${e.number} · ${date}`,
    title: e.lead?.title ?? "Today's edition",
    summary: e.also.length ? `Also: ${e.also.slice(0, 2).map((a) => a.title).join(" · ")}` : e.lead?.summary,
    footer: "One edition a day: the lead, the Record and a lesson",
  });
}
