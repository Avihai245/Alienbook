"use client";
import Link from "next/link";
import { useEffect, useState } from "react";
import { Copy, UserPlus } from "lucide-react";
import { myMissions } from "@/lib/api";
import { useAuth } from "@/features/auth/AuthProvider";
import { BeingAvatar } from "@/components/ui/BeingAvatar";
import { EmptyState } from "@/components/ui/EmptyState";
import { toast } from "@/components/ui/toast";
import { rpc, useAsync } from "@/features/extras/shared/api";
import { SignInPrompt, Skeleton } from "@/features/extras/shared/ui";
import type { Profile } from "@/lib/types";

type Referrals = { count: number; beings: (Profile & { joined_at: string })[] };
const ensureInviteCode = () => rpc<string>("ensure_invite_code");
const myReferrals = () => rpc<Referrals>("my_referrals", { _limit: 50 });

export function InviteScreen() {
  const { user, profile, refreshProfile } = useAuth();
  const [origin, setOrigin] = useState("");
  useEffect(() => { setOrigin(window.location.origin); }, []);
  const code = useAsync(async () => (user ? ensureInviteCode() : null), [user?.id]);
  const refs = useAsync(() => (user ? myReferrals() : Promise.resolve(null)), [user?.id]);
  const missions = useAsync(() => (user ? myMissions() : Promise.resolve([])), [user?.id]);
  useEffect(() => { if (code.data && profile && !profile.invite_code) void refreshProfile(); }, [code.data, profile, refreshProfile]);

  const main = (body: React.ReactNode) => (
    <main className="min-h-screen border-ab-line md:border-x">
      <div className="sticky top-[53px] z-20 border-b border-ab-line bg-ab-bg/80 px-4 py-2 backdrop-blur-xl md:top-0"><h1 className="text-[20px] font-bold leading-6 text-ab-text">Invite</h1></div>
      {body}
    </main>
  );
  if (!user) return main(<SignInPrompt title="Invite someone" body="Sign in to get your personal invite link and see who joined with it." next="/invite" />);
  if (code.error) return main(<EmptyState tone="error" title="Your invite link didn't load" body={code.error} action="Try again" onAction={code.reload} />);

  const link = code.data && origin ? `${origin}/auth?mode=signup&ref=${encodeURIComponent(code.data)}` : "";
  const shown = link.replace(/^https?:\/\//, "");
  const text = "Join me on Alienbook, where people follow disclosure, the documented record and ancient history, with the sources on the table.";
  const copy = async () => {
    try { await navigator.clipboard.writeText(link); toast("Invite link copied"); }
    catch { toast.error("Couldn't copy", "Select the link and copy it manually."); }
  };
  const share = (u: string) => window.open(u, "_blank", "noopener,noreferrer");
  const shares = [
    ["WhatsApp", `https://wa.me/?text=${encodeURIComponent(`${text} ${link}`)}`],
    ["X", `https://x.com/intent/post?text=${encodeURIComponent(text)}&url=${encodeURIComponent(link)}`],
    ["Telegram", `https://t.me/share/url?url=${encodeURIComponent(link)}&text=${encodeURIComponent(text)}`],
  ] as const;
  const inviteMission = (missions.data ?? []).find((m) => m.requirement_type === "invite_count");
  const n = refs.data?.count ?? 0;

  return main(
    <section className="mx-auto flex max-w-[520px] flex-col items-center px-5 py-10 text-center">
      <span className="flex h-20 w-20 items-center justify-center rounded-full bg-ab-accent/15 text-ab-ink"><UserPlus className="h-9 w-9" strokeWidth={1.75} /></span>
      <h2 className="mt-5 text-[30px] font-extrabold leading-9 tracking-[-0.02em] text-ab-text">Invite someone who would add to the conversation</h2>
      <p className="mt-2 text-[15px] leading-6 text-ab-muted">People who sign up with your link are listed here. Invite the researchers, skywatchers and readers you trust.</p>
      <div className="mt-7 flex w-full min-w-0 items-center gap-2 rounded-full border border-ab-line2 p-1.5 pl-5">
        {link ? <span className="min-w-0 flex-1 truncate text-left text-[14px] text-ab-text" title={link}>{shown}</span> : <span className="ab-skeleton h-4 flex-1 rounded" aria-label="Loading your link" />}
        <button onClick={copy} disabled={!link} className="flex h-10 shrink-0 items-center gap-1.5 rounded-full bg-ab-accent px-5 text-[14px] font-bold text-ab-onaccent hover:bg-ab-accent-hover disabled:opacity-50"><Copy className="h-4 w-4" strokeWidth={2} />Copy link</button>
      </div>
      <div className="mt-3 grid w-full grid-cols-3 gap-2">
        {shares.map(([l, u]) => <button key={l} onClick={() => share(u)} disabled={!link} className="h-10 rounded-full border border-ab-line2 text-[14px] font-semibold text-ab-text hover:bg-ab-text/[0.06] disabled:opacity-50">{l}</button>)}
      </div>
      <div className="mt-8 w-full rounded-2xl border border-ab-line bg-ab-surf p-5 text-left">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <span className="text-[15px] font-bold text-ab-text">{refs.loading && !refs.data ? "Counting…" : `${n.toLocaleString("en-US")} joined with your link`}</span>
          {inviteMission ? <Link href="/games?tab=missions" className="text-[12px] font-semibold text-ab-ink hover:underline">{inviteMission.title}: +{inviteMission.reward_starseeds} ✦ each week{inviteMission.claimed ? " · claimed" : ""}</Link> : null}
        </div>
        {refs.loading && !refs.data ? <Skeleton className="mt-4 h-12" />
          : refs.error ? <p className="mt-4 text-[14px] text-ab-danger">{refs.error}</p>
          : n === 0 ? <p className="mt-4 text-[14px] text-ab-muted">No one has joined with your link yet. Share it to start your count.</p>
          : (
            <ul className="mt-3 space-y-2">
              {refs.data!.beings.map((b) => (
                <li key={b.id}><Link href={`/profile/${b.handle}`} className="flex items-center gap-3 rounded-xl border border-ab-line px-3 py-2 hover:bg-ab-text/[0.04]">
                  <span className="h-8 w-8 shrink-0 overflow-hidden rounded-full bg-ab-surf2"><BeingAvatar being={b} /></span>
                  <span className="min-w-0 flex-1 truncate text-[14px] text-ab-text">@{b.handle}</span>
                  <span className="shrink-0 rounded-full bg-ab-accent/15 px-2 py-0.5 text-[11px] font-semibold text-ab-ink">Awakened by you</span>
                </Link></li>
              ))}
            </ul>
          )}
      </div>
      <p className="mt-4 text-[12px] leading-4 text-ab-muted">Your code is {code.data ? <span className="font-mono text-ab-text2">{code.data}</span> : "…"}. Only sign-ups that use your link are counted, and only the server records who invited whom.</p>
    </section>,
  );
}
