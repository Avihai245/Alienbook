// URL-safe keys for entries without ids of their own (pure; safe on the server).
/** A stable, URL-safe key for a timeline event (they have no id of their own). */
export function slugify(s: string, max = 60) {
  return s.toLowerCase().normalize("NFKD").replace(/[\u0300-\u036f]/g, "").replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, max).replace(/-$/, "");
}
export const timelineSlug = (e: { date: string; title: string }) => `${e.date.replace(/[^0-9-]/g, "")}-${slugify(e.title, 50)}`;

