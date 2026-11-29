import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { UserDetailView } from "@/features/admin/UserDetailView";
export const metadata: Metadata = { title: "User" };
export default async function AdminUserPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(id)) notFound();
  return <UserDetailView id={id} />;
}
