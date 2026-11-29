import type { Metadata } from "next";
import { UsersView } from "@/features/admin/UsersView";
export const metadata: Metadata = { title: "Users" };
export default function AdminUsersPage() { return <UsersView />; }
