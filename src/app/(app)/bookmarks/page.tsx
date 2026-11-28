import type { Metadata } from "next";
import { BookmarksView } from "@/features/discovery/BookmarksView";
export const metadata: Metadata = { title: "Bookmarks", robots: { index: false } };
export default function BookmarksPage() { return <BookmarksView />; }
