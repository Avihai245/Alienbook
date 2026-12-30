import type { Metadata } from "next";
import { ListView } from "@/features/lists/ListView";
export const metadata: Metadata = { title: "List", robots: { index: false } };
export default async function ListPage({ params }: { params: Promise<{ id: string }> }) { return <ListView id={(await params).id} />; }
