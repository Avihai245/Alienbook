"use client";
// Your round as a film: watch it, say something, and post it, put it in your story, or send it anywhere else.
// Everyone who sees it on Alienbook can play the same game against your score with one tap.
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { ArrowLeft, Check, Download, Share2 } from "lucide-react";
import { useAuth } from "@/features/auth/AuthProvider";
import { challengePath, challengeUrl } from "@/features/challenge/challenge";
import { GAME_BY_KEY, formatScore } from "@/features/extras/games/catalog";
import { playUrl } from "@/features/guides/guides";
import { createPost, type NewPost } from "@/features/posts/api";
import { emitPostCreated } from "@/features/posts/events";
import { ShareButton } from "@/features/share/ShareButton";
import { uploadMedia } from "@/lib/api";
import { toAppError } from "@/lib/errors";
import { uuid } from "@/lib/uuid";
import { dropKeptRound, keepRound } from "./keep";
import { roundText, type Round } from "./round";

const ring = "focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-white/70";
const quiet = `flex h-12 items-center justify-center gap-2 rounded-full bg-white/10 px-4 text-[15px] font-bold text-white hover:bg-white/20 hover:text-white ${ring}`;

/** The film, or the picture where a film could not be made. */
export function useMedia(r: Pick<Round, "film" | "picture"> | null): string | null {
  const blob = r?.film ?? r?.picture ?? null, [src, setSrc] = useState<string | null>(null);
  useEffect(() => { if (!blob) { setSrc(null); return; } const u = URL.createObjectURL(blob); setSrc(u); return () => URL.revokeObjectURL(u); }, [blob]);
  return src;
}

export function ShareRound({ round, onClose }: { round: Round; onClose: () => void }) {
  const game = GAME_BY_KEY.get(round.game)!, { user, profile } = useAuth(), router = useRouter(), src = useMedia(round);
  const [text, setText] = useState(() => roundText(game, round.score, round.beat)), [to, setTo] = useState<"post" | "story">("post"), [answer, setAnswer] = useState(!!round.from);
  const [busy, setBusy] = useState<number | null>(null), [error, setError] = useState<string | null>(null), [done, setDone] = useState<"post" | "story" | null>(null);
  const id = useRef(uuid()), sent = useRef<string | null>(null), lock = useRef(false), back = useRef<HTMLButtonElement>(null);
  const blob = round.film ?? round.picture, file = round.film ?? (round.picture ? new File([round.picture], `alienbook-${game.key}.jpg`, { type: "image/jpeg" }) : null);
  const followers = profile?.privacy?.default_post_audience === "followers", what = round.film ? "video" : "picture";
  const [canSend, setCanSend] = useState(false);
  useEffect(() => { back.current?.focus({ preventScroll: true }); }, []);
  useEffect(() => { setCanSend(!!blob && !!navigator.canShare?.({ files: [new File([blob], "a", { type: blob.type })] })); }, [blob]);

  const post = async () => {
    if (!user || !blob || lock.current) return; lock.current = true; setBusy(0); setError(null);
    try {
      sent.current ??= await uploadMedia(user.id, blob, "post-media", setBusy);
      const p: NewPost = { id: id.current, content: text.trim(), media_urls: [sent.current], media_alt: [`${formatScore(game, round.score)} in ${game.name}, a ${what} of the round`], link_url: playUrl(challengePath(game, round.score)), visibility: followers ? "followers" : "public", is_burst: to === "story" };
      const quote = to === "post" && answer ? round.from : undefined;
      // The post they answer may be gone by now: then theirs stands on its own. The same id never posts twice.
      await (quote ? createPost({ ...p, quote_of: quote }).catch(() => createPost(p)) : createPost(p));
      emitPostCreated({ id: id.current, parentId: null }); void dropKeptRound(); setDone(to);
    } catch (e) { setError(toAppError(e).message); } finally { lock.current = false; setBusy(null); }
  };
  const join = async () => { await keepRound(round); router.push(`/auth?next=${encodeURIComponent("/games?share=1")}`); };
  const save = () => { if (!file) return; const a = document.createElement("a"), u = URL.createObjectURL(file); a.href = u; a.download = file.name; a.click(); setTimeout(() => URL.revokeObjectURL(u), 10_000); };
  const send = () => { if (file) void navigator.share({ files: [file], text: `${text.trim()} ${challengeUrl(game, round.score)}` }).catch(() => undefined); };

  return (
    <div role="group" aria-label={`Share your ${what}`} className="ab-fade absolute inset-0 z-30 overflow-y-auto bg-[#07070c] text-white">
      <div className="mx-auto flex min-h-full w-full max-w-[920px] flex-col px-4 pb-[calc(20px+env(safe-area-inset-bottom))] pt-[calc(10px+env(safe-area-inset-top))]">
        <button ref={back} onClick={onClose} className={`-ml-1 flex h-11 w-fit items-center gap-2 rounded-full px-3 text-[16px] font-bold hover:bg-white/10 ${ring}`}><ArrowLeft className="h-5 w-5" aria-hidden />Back</button>
        <div className="grid flex-1 content-start items-center gap-5 pt-2 md:grid-cols-[auto_minmax(0,1fr)] md:content-center md:gap-10">
          <div className="mx-auto aspect-[9/16] h-[min(44dvh,420px)] overflow-hidden rounded-3xl bg-black ring-1 ring-white/15 md:h-[min(78dvh,680px)]">
            {src && round.film ? <video key={src} src={src} autoPlay loop muted playsInline controls controlsList="nodownload nofullscreen" aria-label="Your round" className="h-full w-full object-cover" /> : src ? <img src={src} alt="Your result" className="h-full w-full object-cover" /> : null}
          </div>
          <div className="mx-auto w-full max-w-[460px]">
            {done ? (
              <div>
                <p role="status" className="flex items-center gap-2.5 text-[26px] font-extrabold leading-8"><Check className="h-7 w-7 text-[#d3f82b]" strokeWidth={3} aria-hidden />{done === "story" ? "It is in your story" : "It is on Alienbook"}</p>
                <p className="mt-2 text-[16px] leading-6 text-white/80">Anyone who sees it can play against your score with one tap.</p>
                <div className="mt-5 grid gap-2.5">
                  <Link href={`/post/${id.current}`} className={`flex h-14 items-center justify-center rounded-full bg-[#d3f82b] text-[18px] font-extrabold text-[#0b0e0a] hover:text-[#0b0e0a] ${ring}`}>See it</Link>
                  <ShareButton direct url={challengeUrl(game, round.score)} text={roundText(game, round.score, round.beat)} label="Challenge a friend" className="[&>button]:h-12 [&>button]:w-full [&>button]:justify-center [&>button]:border-white/25 [&>button]:text-white" />
                  <button onClick={onClose} className={quiet}>Keep playing</button>
                </div>
              </div>
            ) : (
              <>
                {user ? (
                  <form onSubmit={(e) => { e.preventDefault(); void post(); }}>
                    <div role="group" aria-label="Where to post it" className="grid grid-cols-2 gap-1 rounded-full bg-white/10 p-1 text-[15px] font-extrabold">
                      {([["post", round.film ? "Post and reel" : "Post"], ["story", "Story, 24 hours"]] as const).map(([k, t]) => <button key={k} type="button" aria-pressed={to === k} onClick={() => setTo(k)} className={`h-11 rounded-full ${ring} ${to === k ? "bg-white text-[#0b0e0a]" : "hover:bg-white/15"}`}>{t}</button>)}
                    </div>
                    <textarea value={text} onChange={(e) => setText(e.target.value)} maxLength={500} rows={2} dir="auto" aria-label={`What to say with the ${what}`} placeholder="Say something about it" className={`mt-3 block w-full resize-none rounded-2xl bg-white/10 px-4 py-3 text-[16px] leading-6 text-white placeholder:text-white/60 ${ring}`} />
                    {round.from && to === "post" ? <label className="mt-2 flex min-h-11 cursor-pointer items-center gap-3 text-[15px] font-semibold"><input type="checkbox" checked={answer} onChange={(e) => setAnswer(e.target.checked)} className="h-5 w-5 accent-[#d3f82b]" />Answer the post that challenged me</label> : null}
                    {error ? <p role="alert" className="mt-2 text-[15px] font-semibold text-[#ff8a94]">{error}</p> : null}
                    <button disabled={!blob || busy != null} className={`relative mt-3 h-14 w-full overflow-hidden rounded-full bg-[#d3f82b] text-[18px] font-extrabold text-[#0b0e0a] disabled:bg-[#d3f82b]/70 ${ring}`}>
                      {busy != null ? <span aria-hidden className="absolute inset-y-0 left-0 bg-[#d3f82b] transition-[width]" style={{ width: `${Math.round(busy * 100)}%` }} /> : null}
                      <span className="relative">{busy != null ? "Posting" : to === "story" ? "Add to my story" : followers ? "Post to my followers" : "Post"}</span>
                    </button>
                  </form>
                ) : (
                  <div>
                    <p className="text-[24px] font-extrabold leading-8">Show everyone how you did it</p>
                    <p className="mt-1.5 text-[16px] leading-6 text-white/80">Join free to post it. Your {what} waits for you here.</p>
                    <button onClick={() => void join()} className={`mt-4 h-14 w-full rounded-full bg-[#d3f82b] text-[18px] font-extrabold text-[#0b0e0a] ${ring}`}>Join and post it</button>
                  </div>
                )}
                <div className="mt-2.5 flex gap-2.5">{canSend ? <button onClick={send} className={`${quiet} flex-1`}><Share2 className="h-4 w-4" aria-hidden />Other apps</button> : null}<button onClick={save} disabled={!file} className={`${quiet} flex-1`}><Download className="h-4 w-4" aria-hidden />Save</button></div>
                <p className="mt-3 text-[14px] leading-5 text-white/70">Made on your device. Nobody sees it until you share it.</p>
              </>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
