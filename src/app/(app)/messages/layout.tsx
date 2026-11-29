import { Suspense, type ReactNode } from "react";
import { MessagesApp } from "@/features/messaging/MessagesApp";

// The chat list and the open conversation share one client tree so switching chats keeps the list
// (and its realtime subscription) mounted. The pages only carry metadata.
export default function MessagesLayout({ children }: { children: ReactNode }) {
  return (
    <>
      <Suspense fallback={null}><MessagesApp /></Suspense>
      {children}
    </>
  );
}
