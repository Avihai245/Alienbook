import type { Metadata } from "next";
import { ListsView } from "@/features/lists/ListsView";
export const metadata: Metadata = { title: "Lists", robots: { index: false } };
export default function ListsPage() { return <ListsView />; }
