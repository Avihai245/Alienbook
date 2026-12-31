// Which pages members make are worth a search engine's time. A "hi" on its own page helps nobody who searches, and many
// such pages drag down how the whole site is judged. Nothing changes for people: every post and profile still opens.
type PostLike = { content: string | null; media_urls?: string[] | null; counts?: { replies?: number } | null };
export const worthIndexing = (p: PostLike) => (p.content ?? "").trim().length >= 80 || !!p.media_urls?.length || (p.counts?.replies ?? 0) >= 2;
type ProfileLike = { bio?: string | null; posts_count?: number | null };
export const profileWorthIndexing = (p: ProfileLike) => (p.bio ?? "").trim().length >= 20 || (p.posts_count ?? 0) >= 3;
