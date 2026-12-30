import { toast } from "@/components/ui/toast";

/** The phone's share sheet when there is one, otherwise the clipboard. */
export async function shareLink(url: string, title: string) {
  const phone = typeof navigator.share === "function" && window.matchMedia("(hover: none)").matches;
  try {
    if (phone) { await navigator.share({ url, title }); return; }
    await navigator.clipboard.writeText(url);
    toast("Link copied", url.replace(/^https?:\/\//, ""));
  } catch (e) { if ((e as Error).name !== "AbortError") toast.error("Couldn't copy the link", url); }
}
/** Anyone with this link signs in and lands in a chat with me. No phone number on either side. */
export const chatLink = (handle: string) => `${window.location.origin}/messages?to=${encodeURIComponent(handle)}`;
