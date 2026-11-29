"use client";
// Tiny in-page event bus so a post created in the modal shows up in whichever feed is mounted,
// and reaction/follow changes stay in sync across every card that renders the same entity.
type PostCreated = { id: string; parentId: string | null };
type PostPatched = { id: string; patch: Record<string, unknown> };

export function emitPostCreated(d: PostCreated) { window.dispatchEvent(new CustomEvent("ab:post-created", { detail: d })); }
export function onPostCreated(fn: (d: PostCreated) => void) {
  const h = (e: Event) => fn((e as CustomEvent<PostCreated>).detail);
  window.addEventListener("ab:post-created", h);
  return () => window.removeEventListener("ab:post-created", h);
}
export function emitPostPatched(d: PostPatched) { window.dispatchEvent(new CustomEvent("ab:post-patched", { detail: d })); }
export function onPostPatched(fn: (d: PostPatched) => void) {
  const h = (e: Event) => fn((e as CustomEvent<PostPatched>).detail);
  window.addEventListener("ab:post-patched", h);
  return () => window.removeEventListener("ab:post-patched", h);
}
export function emitPostRemoved(id: string) { window.dispatchEvent(new CustomEvent("ab:post-removed", { detail: id })); }
export function onPostRemoved(fn: (id: string) => void) {
  const h = (e: Event) => fn((e as CustomEvent<string>).detail);
  window.addEventListener("ab:post-removed", h);
  return () => window.removeEventListener("ab:post-removed", h);
}
export function emitFollowChanged(userId: string, state: "following" | "requested" | "none") {
  window.dispatchEvent(new CustomEvent("ab:follow", { detail: { userId, state } }));
}
export function onFollowChanged(fn: (d: { userId: string; state: "following" | "requested" | "none" }) => void) {
  const h = (e: Event) => fn((e as CustomEvent<{ userId: string; state: "following" | "requested" | "none" }>).detail);
  window.addEventListener("ab:follow", h);
  return () => window.removeEventListener("ab:follow", h);
}
