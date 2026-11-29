"use client";
import { useState, type ReactNode } from "react";
import { useAdmin } from "./AdminShell";
import { adminGrowth } from "./api";
import { ColumnChart, LineChart, StackedColumns } from "./charts";
import { Card, Chips, Empty, ErrorBlock, Loading, NoAccess, Pill, Section, Stat, fmtDate, fmtDateTime, nf, pct, useAsync } from "./ui";
import type { Growth, GrowthUserType } from "./types";

type RangeKey = "30" | "90" | "180";
const RANGES: { key: RangeKey; label: string }[] = [{ key: "30", label: "30 days" }, { key: "90", label: "90 days" }, { key: "180", label: "180 days" }];
const TYPES: { key: GrowthUserType; label: string }[] = [{ key: "real", label: "Real users" }, { key: "test", label: "Test accounts" }, { key: "demo", label: "Demo profiles" }];
const NO_DATA = "No data recorded for this period";
const SMALL = 20;          // cohorts below this size are flagged: one being moves the rate by 5 points or more

const sum = (xs: (number | null)[]) => xs.reduce<number>((a, b) => a + (b ?? 0), 0);

export function GrowthView() {
  const { can } = useAdmin();
  const allowed = can("growth");
  const [range, setRange] = useState<RangeKey>("30");
  const [type, setType] = useState<GrowthUserType>("real");
  const { data, error, loading, reload } = useAsync<Growth | null>(() => (allowed ? adminGrowth(Number(range), type) : Promise.resolve(null)), [range, type, allowed]);
  if (!allowed) return <NoAccess what="growth analytics" />;
  return (
    <div>
      <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
        <Chips label="Date range" options={RANGES} value={range} onChange={setRange} />
        <Chips label="User type" options={TYPES} value={type} onChange={setType} />
      </div>
      <div className="mt-5">
        {error ? <ErrorBlock error={error} onRetry={reload} /> : !data ? <Loading rows={6} /> : (
          <div className={loading ? "opacity-60 transition-opacity" : "transition-opacity"} aria-busy={loading}><Body g={data} /></div>
        )}
      </div>
    </div>
  );
}

function Body({ g }: { g: Growth }) {
  const s = g.series, ut = g.range.user_type;
  const who = ut === "real" ? "real users" : ut === "test" ? "test accounts" : "demo profiles";
  const trackedDays = s.filter((x) => x.dau != null);
  const last7 = trackedDays.slice(-7);
  const stick = last7.filter((x) => (x.mau ?? 0) > 0);
  const stickiness = stick.length ? stick.reduce((a, x) => a + (x.dau as number) / (x.mau as number), 0) / stick.length : null;
  const signups = sum(s.map((x) => x.signups));
  const done = s.slice(0, -2);                                           // activation needs 24 h after the signup day
  const actBase = sum(done.filter((x) => x.activated != null).map((x) => x.signups));
  const act = sum(done.map((x) => x.activated));
  const posts = sum(s.map((x) => x.posts)), replies = sum(s.map((x) => x.replies)), reactions = sum(s.map((x) => x.reactions)), follows = sum(s.map((x) => x.follows));
  const latest = trackedDays[trackedDays.length - 1];
  const c = g.concentration;

  return (
    <>
      <p className="text-[13px] leading-5 text-ab-muted">
        {fmtDate(g.range.from)} – {fmtDate(g.range.to)} (UTC), {who}. Read from a daily rollup{g.refreshed_at ? ` refreshed ${fmtDateTime(g.refreshed_at)}` : ""}; today is still filling in.
        {g.tracked ? (g.activity_tracking_started ? ` Activity is tracked since ${fmtDate(g.activity_tracking_started)}; earlier days are not backfilled.` : " No activity day has been recorded yet.") : ""}
      </p>
      {g.tracked && trackedDays.length < 14 ? (
        <Note>Only {trackedDays.length} tracked {trackedDays.length === 1 ? "day" : "days"} so far. Treat active-user trends, stickiness and retention as early readings until at least two weeks (D7) or five weeks (D30) of history exist.</Note>
      ) : null}

      <Section title="Acquisition" id="g-acq" sub="New profiles per UTC day, and how many did something within their first 24 hours.">
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
          <Stat label="Signups in range" value={nf(signups)} />
          <Stat label="Activation" value={ut === "demo" ? "—" : pct(act, actBase)}
            sub={ut === "demo" ? "not applicable to automated profiles" : actBase ? `${nf(act)} of ${nf(actBase)} posted, replied, reacted or followed within 24 h${actBase < SMALL ? " · small sample" : ""}` : "no completed signup day in range"} />
          <Stat label="Signups per day" value={(signups / s.length).toFixed(1)} sub="average over the range" />
        </div>
        <Card className="mt-3 p-4">
          <h3 className="mb-2 text-[15px] font-bold text-ab-text">New signups</h3>
          {signups > 0 ? <ColumnChart data={s.map((x) => ({ day: x.day, n: x.signups }))} label="New signups per day" unit="signups" /> : <Empty title={NO_DATA} />}
        </Card>
      </Section>

      {g.tracked ? (
        <>
          <Section title="Retention" id="g-ret" sub="Weekly signup cohorts (weeks start Monday, UTC). Dn = active again exactly n days after signing up; a signup day counts only once day n is over.">
            <Cohorts g={g} />
          </Section>

          <Section title="Active beings" id="g-act" sub="Distinct beings with at least one tracked action (post, reply, reaction, follow, message or app open).">
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
              <Stat label="DAU (latest day)" value={nf(latest?.dau ?? null)} />
              <Stat label="WAU" value={nf(latest?.wau ?? null)} sub="7 days to the latest day" />
              <Stat label="MAU" value={nf(latest?.mau ?? null)} sub="30 days to the latest day" />
              <Stat label="Stickiness (DAU ÷ MAU)" value={stickiness == null ? "—" : `${Math.round(stickiness * 1000) / 10}%`}
                sub={stickiness == null ? "needs tracked activity" : `average of the last ${stick.length} tracked ${stick.length === 1 ? "day" : "days"}${trackedDays.length < 30 ? " · MAU window not full yet" : ""}`} />
            </div>
            <Card className="mt-3 p-4">
              <h3 className="mb-2 text-[15px] font-bold text-ab-text">Daily active {who}</h3>
              {trackedDays.length ? <LineChart data={s.map((x) => ({ day: x.day, n: x.dau }))} label={`Daily active ${who}`} unit="active" /> : <Empty title={NO_DATA} />}
            </Card>
          </Section>
        </>
      ) : (
        <Section title="Activity and retention" id="g-ret">
          <Empty title="Not tracked for demo profiles" body="Demo profiles are automated and never write activity days, so active-user counts, activation and retention exist only for real users and test accounts." />
        </Section>
      )}

      <Section title="Creation and interaction" id="g-eng" sub="Rows written per UTC day by this user type.">
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
          <Stat label="Posts" value={nf(posts)} />
          <Stat label="Replies" value={nf(replies)} sub={posts ? `${(replies / posts).toFixed(2)} per post` : undefined} />
          <Stat label="Reactions" value={nf(reactions)} sub={posts + replies ? `${(reactions / (posts + replies)).toFixed(2)} per transmission` : undefined} />
          <Stat label="Follows" value={nf(follows)} />
        </div>
        <div className="mt-3 grid grid-cols-1 gap-3 lg:grid-cols-2">
          <Card className="min-w-0 p-4">
            <h3 className="mb-2 text-[15px] font-bold text-ab-text">Posts and replies</h3>
            {posts + replies > 0 ? <StackedColumns data={s.map((x) => ({ day: x.day, posts: x.posts, replies: x.replies }))} label="Posts and replies per day" height={170}
              keys={[{ key: "posts", label: "Posts", color: "var(--viz-real)" }, { key: "replies", label: "Replies", color: "var(--viz-test)" }]} /> : <Empty title={NO_DATA} />}
          </Card>
          <Card className="min-w-0 p-4">
            <h3 className="mb-2 text-[15px] font-bold text-ab-text">Reactions and follows</h3>
            {reactions + follows > 0 ? <StackedColumns data={s.map((x) => ({ day: x.day, reactions: x.reactions, follows: x.follows }))} label="Reactions and follows per day" height={170}
              keys={[{ key: "reactions", label: "Reactions", color: "var(--viz-real)" }, { key: "follows", label: "Follows", color: "var(--viz-test)" }]} /> : <Empty title={NO_DATA} />}
          </Card>
          <Card className="min-w-0 p-4">
            <h3 className="text-[15px] font-bold text-ab-text">Beings who created</h3>
            <p className="mb-2 text-[12px] text-ab-muted">Distinct authors of a post or reply per day.</p>
            {s.some((x) => x.creators > 0) ? <ColumnChart data={s.map((x) => ({ day: x.day, n: x.creators }))} label="Distinct creators per day" unit="creators" /> : <Empty title={NO_DATA} />}
          </Card>
          <Card className="min-w-0 p-4">
            <h3 className="text-[15px] font-bold text-ab-text">Beings who interacted</h3>
            <p className="mb-2 text-[12px] text-ab-muted">Distinct beings who posted, replied, reacted or followed per day.</p>
            {s.some((x) => x.interactors > 0) ? <ColumnChart data={s.map((x) => ({ day: x.day, n: x.interactors }))} label="Distinct interacting beings per day" unit="beings" /> : <Empty title={NO_DATA} />}
          </Card>
        </div>
      </Section>

      <Section title="Where the activity is" id="g-top" sub={`Last ${g.range.list_window_days} days, ${who}. Refreshed hourly.`}>
        <div className="grid grid-cols-1 gap-3 lg:grid-cols-2">
          <RankList title="Top communities" unit="transmissions" empty="No community activity in this window."
            rows={g.top_communities.map((x) => ({ key: x.id, label: x.name, sub: `${nf(x.authors)} ${x.authors === 1 ? "author" : "authors"}`, n: x.posts }))} />
          <RankList title="Top hashtags" unit="uses" empty="No hashtags were used in this window."
            rows={g.top_hashtags.map((x) => ({ key: x.tag, label: `#${x.tag}`, sub: `${nf(x.authors)} ${x.authors === 1 ? "author" : "authors"}`, n: x.uses }))} />
        </div>
        <Card className="mt-3 p-4">
          <h3 className="text-[15px] font-bold text-ab-text">Creator concentration</h3>
          <p className="text-[12px] text-ab-muted">How much of the output and of the reactions received belongs to the most active tenth of creators. High values mean the network depends on a few voices.</p>
          {!c || c.creators === 0 ? <div className="mt-3"><Empty title={NO_DATA} body="Nobody of this type posted in the window." /></div> : (
            <>
              <div className="mt-3 grid grid-cols-2 gap-3 sm:grid-cols-3">
                <Stat label="Creators" value={nf(c.creators)} sub={`${nf(c.posts)} posts`} />
                <Stat label={`Posts by the top ${nf(c.top_n)}`} value={c.top_post_share == null ? "—" : `${Math.round(c.top_post_share * 1000) / 10}%`} sub="top 10% of creators by posts" />
                <Stat label={`Reactions to the top ${nf(c.top_n)}`} value={c.top_reaction_share == null ? "—" : `${Math.round(c.top_reaction_share * 1000) / 10}%`} sub={`of ${nf(c.reactions_received)} reactions received`} />
              </div>
              {c.creators < 10 ? <Note>Fewer than 10 creators in this window: the top 10% is a single being, so these shares say little yet.</Note> : null}
              {c.top.length ? (
                <ol className="mt-3 divide-y divide-ab-line rounded-xl border border-ab-line">
                  {c.top.map((t, i) => (
                    <li key={(t.handle ?? "deleted") + i} className="flex items-center justify-between gap-3 px-3 py-2 text-[14px]">
                      <span className="min-w-0 truncate font-semibold text-ab-text">{i + 1}. {t.handle ? `@${t.handle}` : "deleted account"}</span>
                      <span className="shrink-0 tabular-nums text-ab-muted">{nf(t.reactions)} reactions · {nf(t.posts)} posts</span>
                    </li>
                  ))}
                </ol>
              ) : null}
            </>
          )}
        </Card>
      </Section>
    </>
  );
}

function Note({ children }: { children: ReactNode }) {
  return <p className="mt-3 rounded-xl border border-ab-line2 bg-ab-text/[0.04] px-3 py-2 text-[13px] leading-5 text-ab-text">{children}</p>;
}

function Cohorts({ g }: { g: Growth }) {
  if (g.cohorts.length === 0) return <Empty title="No signup cohorts yet" body="Cohorts appear once beings of this type sign up." />;
  const cell = (n: number, base: number) => base === 0
    ? <span className="text-ab-muted" title="This day has not been reached yet, or activity was not tracked then">not yet</span>
    : <span><span className="font-bold text-ab-text">{pct(n, base)}</span> <span className="text-ab-muted">{nf(n)}/{nf(base)}</span></span>;
  return (
    <Card className="overflow-x-auto">
      <table className="w-full min-w-[560px] text-left text-[14px]">
        <caption className="sr-only">Retention by weekly signup cohort</caption>
        <thead>
          <tr className="border-b border-ab-line text-[12px] text-ab-muted">
            <th scope="col" className="px-4 py-2 font-semibold">Week of</th><th scope="col" className="px-4 py-2 text-right font-semibold">Signups</th>
            <th scope="col" className="px-4 py-2 font-semibold">Activated (24 h)</th><th scope="col" className="px-4 py-2 font-semibold">D1</th>
            <th scope="col" className="px-4 py-2 font-semibold">D7</th><th scope="col" className="px-4 py-2 font-semibold">D30</th>
          </tr>
        </thead>
        <tbody>
          {g.cohorts.map((c) => (
            <tr key={c.week} className="border-b border-ab-line last:border-0">
              <th scope="row" className="whitespace-nowrap px-4 py-2 font-semibold text-ab-text">{fmtDate(c.week)} {c.signups < SMALL ? <Pill title={`Fewer than ${SMALL} signups: rates move a lot with one being`}>small sample</Pill> : null}</th>
              <td className="px-4 py-2 text-right tabular-nums text-ab-text">{nf(c.signups)}</td>
              <td className="whitespace-nowrap px-4 py-2 tabular-nums">{cell(c.activated, c.activation_base)}</td>
              <td className="whitespace-nowrap px-4 py-2 tabular-nums">{cell(c.d1, c.d1_base)}</td>
              <td className="whitespace-nowrap px-4 py-2 tabular-nums">{cell(c.d7, c.d7_base)}</td>
              <td className="whitespace-nowrap px-4 py-2 tabular-nums">{cell(c.d30, c.d30_base)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </Card>
  );
}

function RankList({ title, rows, unit, empty }: { title: string; unit: string; empty: string; rows: { key: string; label: string; sub: string; n: number }[] }) {
  const max = Math.max(1, ...rows.map((r) => r.n));
  return (
    <Card className="min-w-0 p-4">
      <h3 className="text-[15px] font-bold text-ab-text">{title}</h3>
      {rows.length === 0 ? <p className="mt-2 text-[13px] text-ab-muted">{empty}</p> : (
        <ol className="mt-2 space-y-2">
          {rows.map((r) => (
            <li key={r.key}>
              <div className="flex items-baseline justify-between gap-3 text-[14px]">
                <span className="min-w-0 truncate font-semibold text-ab-text">{r.label} <span className="font-normal text-ab-muted">· {r.sub}</span></span>
                <span className="shrink-0 tabular-nums text-ab-text">{nf(r.n)} <span className="text-ab-muted">{unit}</span></span>
              </div>
              <div aria-hidden className="mt-1 h-1.5 rounded-full bg-ab-text/[0.08]"><div className="h-1.5 rounded-full" style={{ width: `${Math.max(2, (r.n / max) * 100)}%`, background: "var(--viz-mark)" }} /></div>
            </li>
          ))}
        </ol>
      )}
    </Card>
  );
}
