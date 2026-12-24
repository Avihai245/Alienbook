import { entryFor } from "@/features/atlas/entries";
import { LEDGER_LINE } from "@/features/share/record";
import { OG_SIZE, OG_TYPE, ogCard } from "@/features/share/og";

export const alt = "An entry in the Alienbook Record";
export const size = OG_SIZE;
export const contentType = OG_TYPE;
export const revalidate = 86400;

export default async function Image({ params }: { params: { id: string } | Promise<{ id: string }> }) {
  const e = entryFor("archive", (await params).id);
  if (!e) return ogCard({ eyebrow: "The Record", title: "The Record on Alienbook" });
  return ogCard({ eyebrow: `The Record · Case file · ${e.meta}`, title: e.title, summary: e.lead, footer: LEDGER_LINE[e.ledger] ?? "Every entry labelled by what it rests on" });
}
