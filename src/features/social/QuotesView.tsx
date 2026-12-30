"use client";
import { BackHeader } from "@/features/thread/PostDetail";
import { PagedPosts } from "./PagedPosts";
import { getQuotes } from "./api";

export function QuotesView({ id }: { id: string }) {
  return (
    <main className="ab-page min-h-screen border-ab-line md:border-x">
      <BackHeader title="Quotes" />
      <PagedPosts id={`quotes:${id}`} load={(c) => getQuotes(id, c)} empty={{ title: "No quotes yet", body: "When someone quotes this post, it shows up here." }} />
    </main>
  );
}
