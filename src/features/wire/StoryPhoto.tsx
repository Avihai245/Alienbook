// The photo of a Wire story: a small square in lists, and the full picture with its caption in the article. The same
// story keeps the same photo in the feed, in the lists and on its page.
import { photoFor } from "@/features/guides/photos";
import { poolOfTopic } from "@/features/pages/pages";

type Story = { title: string; body?: string | null; topic: string; id: string };
/** The one photo a story keeps everywhere. */
export const storyPhoto = (s: { title: string; summary: string | null; topic: string; id: string }) => photoOf({ ...s, body: s.summary });
const photoOf = (s: Story) => photoFor(s.title, s.body ?? "", poolOfTopic(s.topic), `wire:${s.id}`);

export function StoryPhoto({ size = 68, ...s }: Story & { size?: number }) {
  return <img src={photoOf(s).src.replace("/photos/", "/photos/s/")} alt="" width={size} height={size} loading="lazy" decoding="async" className="shrink-0 self-start rounded-xl bg-ab-surf2 object-cover" style={{ width: size, height: size }} />;
}

export function StoryFigure(s: Story) {
  const p = photoOf(s);
  return (
    <figure className="m-0 border-b border-ab-line">
      <img src={p.src} alt="" decoding="async" className="aspect-[16/9] w-full bg-ab-surf2 object-cover" />
      <figcaption className="px-5 py-2.5 text-[13px] leading-[18px] text-ab-muted md:px-8">{p.art ? "Illustration" : "File photo"}: {p.caption}. <a href={p.page} target="_blank" rel="noopener noreferrer" className="underline!">{p.credit}</a></figcaption>
    </figure>
  );
}
