"use client";
import { useEffect, useState } from "react";
import { Search } from "lucide-react";
import { useAdmin } from "./AdminShell";
import { automationHealth, listDemoProfiles } from "./api";
import { StackedColumns } from "./charts";
import { Card, Chips, Empty, ErrorBlock, Loading, NoAccess, Pill, Section, Stat, Who, ago, fmtDate, fmtDateTime, inputCls, nf, useAsync } from "./ui";
import type { AutomationDay, AutomationHealth } from "./types";
import { DemoPortraits } from "./DemoPortraits";
import { AcademyAudio } from "./AcademyAudio";
import { ContentStudio } from "./ContentStudio";

const WINDOWS = [{ key: "14", label: "14 days" }, { key: "30", label: "30 days" }, { key: "60", label: "60 days" }] as const;

function dur(a: string, b: string) {
  const m = Math.round((new Date(b).getTime() - new Date(a).getTime()) / 60000);
  return m < 60 ? `${m} min` : `${Math.floor(m / 60)} h ${m % 60} min`;
}
function DayStatus({ s }: { s: AutomationDay["status"] }) {
  return s === "ran" ? <Pill tone="accent">ran</Pill> : s === "continued" ? <Pill title="Rows were written, but the run started on the previous day">continued</Pill>
    : s === "pending" ? <Pill>not yet today</Pill> : <Pill tone="danger">missed</Pill>;
}

export function AutomationView() {
  const { can } = useAdmin();
  const allowed = can("automation");
  const [win, setWin] = useState<"14" | "30" | "60">("30");
  const { data, error, loading, reload } = useAsync(() => (allowed ? automationHealth(Number(win)) : Promise.resolve(null)), [win, allowed]);
  if (!allowed) return <NoAccess what="automation health" />;
  return (
    <div>
      <Card className="p-4">
        <p className="text-[14px] leading-5 text-ab-text">
          The demo content automation runs <b>outside Alienbook</b>: it writes posts, replies and follows for demo profiles directly to the database, around <b>14:30 UTC</b> daily.
          This page only reads the rows it wrote. Nothing here schedules, triggers or re-runs it.
        </p>
        <p className="mt-2 text-[12px] leading-4 text-ab-muted">
          Runs are reconstructed from <code>transmissions.inserted_at</code> and <code>follows.inserted_at</code> of demo-authored rows; a gap of more than 2 hours starts a new run.
          Rows that existed before migration 20261129000100 had <code>inserted_at</code> backfilled from <code>created_at</code>, so for that history the times reflect the post&apos;s displayed time, not the real write time — runs there may merge or split.
        </p>
      </Card>
      <div className="mt-4"><Chips label="Window" options={[...WINDOWS]} value={win} onChange={setWin} /></div>
      <div className="mt-4">
        {error ? <ErrorBlock error={error} onRetry={reload} /> : !data ? <Loading rows={5} /> : <div className={loading ? "opacity-60" : ""}><Health h={data} /></div>}
      </div>
      <ContentStudio />
      <DemoPortraits />
      <AcademyAudio />
      <DemoProfiles />
    </div>
  );
}

function Health({ h }: { h: AutomationHealth }) {
  const last = h.last_run;
  const [allRuns, setAllRuns] = useState(false);
  const runs = allRuns ? h.runs : h.runs.slice(0, 15);
  return (
    <>
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Stat label="Last run" value={last ? ago(last.started) : "none in window"} sub={last ? `${fmtDateTime(last.started)} · ${nf(last.rows)} rows` : h.last_event_at ? `last demo write ${fmtDateTime(h.last_event_at)}` : "no demo writes recorded"} />
        <Stat label="Expected next ≈" value={!h.expected_next_estimate ? "—" : new Date(h.expected_next_estimate).getTime() < Date.now() ? "overdue" : ago(h.expected_next_estimate)}
          tone={h.expected_next_estimate && new Date(h.expected_next_estimate).getTime() < Date.now() ? "danger" : undefined}
          sub={h.expected_next_estimate ? `estimate only: last run + 24 h = ${fmtDateTime(h.expected_next_estimate)}` : "needs at least one run"} />
        <Stat label="Typical start (UTC)" value={h.typical_start_utc ?? "—"} sub="median start time of runs in window" />
        <Stat label="Days with a run" value={`${nf(h.ran_days)} / ${nf(h.days.length)}`} sub={`${nf(h.missed_days)} missed (no demo rows at all)`} tone={h.missed_days ? "danger" : undefined} />
      </div>

      <Section title="Per-day history" sub="Demo rows by insert day (UTC).">
        <Card className="p-4">
          {h.days.every((d) => d.posts + d.replies + d.follows === 0) ? <Empty title="No data recorded for this period" /> : (
            <StackedColumns data={[...h.days].reverse()} label="Demo rows written per day"
              keys={[{ key: "posts", label: "Posts", color: "var(--viz-real)" }, { key: "replies", label: "Replies", color: "var(--viz-test)" }, { key: "follows", label: "Follows", color: "var(--viz-demo)" }]} />
          )}
        </Card>
        <Card className="mt-3 overflow-x-auto">
          <table className="w-full min-w-[480px] text-left text-[13px]">
            <caption className="sr-only">Automation status per day</caption>
            <thead><tr className="border-b border-ab-line text-[12px] text-ab-muted"><th scope="col" className="px-4 py-2 font-semibold">Day</th><th scope="col" className="px-4 py-2 font-semibold">Status</th><th scope="col" className="px-4 py-2 text-right font-semibold">Runs started</th><th scope="col" className="px-4 py-2 text-right font-semibold">Posts</th><th scope="col" className="px-4 py-2 text-right font-semibold">Replies</th><th scope="col" className="px-4 py-2 text-right font-semibold">Follows</th></tr></thead>
            <tbody>{h.days.map((d) => (
              <tr key={d.day} className="border-b border-ab-line last:border-0">
                <td className="px-4 py-1.5 text-ab-text">{fmtDate(d.day)}</td><td className="px-4 py-1.5"><DayStatus s={d.status} /></td>
                <td className="px-4 py-1.5 text-right tabular-nums text-ab-text">{nf(d.runs)}</td><td className="px-4 py-1.5 text-right tabular-nums text-ab-text">{nf(d.posts)}</td>
                <td className="px-4 py-1.5 text-right tabular-nums text-ab-text">{nf(d.replies)}</td><td className="px-4 py-1.5 text-right tabular-nums text-ab-text">{nf(d.follows)}</td>
              </tr>
            ))}</tbody>
          </table>
        </Card>
      </Section>

      <Section title={`Runs (${h.runs.length})`} sub={`Since ${fmtDateTime(h.since)}, newest first.`}>
        {h.runs.length === 0 ? <Empty title="No runs in this window" body={h.last_event_at ? `The last demo write was ${fmtDateTime(h.last_event_at)}.` : undefined} /> : (
          <Card className="overflow-x-auto">
            <table className="w-full min-w-[520px] text-left text-[13px]">
              <caption className="sr-only">Automation runs</caption>
              <thead><tr className="border-b border-ab-line text-[12px] text-ab-muted"><th scope="col" className="px-4 py-2 font-semibold">Started</th><th scope="col" className="px-4 py-2 font-semibold">Duration</th><th scope="col" className="px-4 py-2 text-right font-semibold">Posts</th><th scope="col" className="px-4 py-2 text-right font-semibold">Replies</th><th scope="col" className="px-4 py-2 text-right font-semibold">Follows</th><th scope="col" className="px-4 py-2 text-right font-semibold">Rows</th></tr></thead>
              <tbody>{runs.map((r) => (
                <tr key={r.started} className="border-b border-ab-line last:border-0">
                  <td className="px-4 py-1.5 text-ab-text">{fmtDateTime(r.started)}</td><td className="px-4 py-1.5 text-ab-muted">{dur(r.started, r.ended)}</td>
                  <td className="px-4 py-1.5 text-right tabular-nums text-ab-text">{nf(r.posts)}</td><td className="px-4 py-1.5 text-right tabular-nums text-ab-text">{nf(r.replies)}</td>
                  <td className="px-4 py-1.5 text-right tabular-nums text-ab-text">{nf(r.follows)}</td><td className="px-4 py-1.5 text-right font-bold tabular-nums text-ab-text">{nf(r.rows)}</td>
                </tr>
              ))}</tbody>
            </table>
            {h.runs.length > 15 ? <button onClick={() => setAllRuns((v) => !v)} className="w-full border-t border-ab-line px-4 py-2.5 text-[13px] font-bold text-ab-ink hover:bg-ab-text/[0.03]">{allRuns ? "Show the latest 15" : `Show all ${h.runs.length} runs`}</button> : null}
          </Card>
        )}
      </Section>
      <p className="mt-3 text-[12px] text-ab-muted">All-time demo totals: {nf(h.totals.demo_profiles)} profiles · {nf(h.totals.posts)} posts · {nf(h.totals.replies)} replies · {nf(h.totals.follows)} follows.</p>
    </>
  );
}

function DemoProfiles() {
  const [q, setQ] = useState(""); const [query, setQuery] = useState("");
  useEffect(() => { const t = setTimeout(() => setQuery(q.trim()), 300); return () => clearTimeout(t); }, [q]);
  const { data, error, reload } = useAsync(() => listDemoProfiles(query), [query]);
  return (
    <Section title="Demo profiles" sub="Automated profiles. Always labeled Demo in the app and excluded from real-user metrics.">
      <label className="relative mb-3 block max-w-[360px]">
        <span className="sr-only">Search demo profiles</span>
        <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-ab-muted" aria-hidden />
        <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search demo profiles" className={`${inputCls} pl-9`} />
      </label>
      {error ? <ErrorBlock error={error} onRetry={reload} /> : !data ? <Loading rows={5} /> : data.items.length === 0 ? <Empty title="No demo profiles match" /> : (
        <Card className="overflow-x-auto">
          <table className="w-full min-w-[640px] text-left text-[13px]">
            <caption className="sr-only">Demo profiles with activity</caption>
            <thead><tr className="border-b border-ab-line text-[12px] text-ab-muted">
              <th scope="col" className="px-4 py-2 font-semibold">Profile</th><th scope="col" className="px-3 py-2 text-right font-semibold">Posts</th><th scope="col" className="px-3 py-2 text-right font-semibold">Replies</th>
              <th scope="col" className="px-3 py-2 text-right font-semibold">Follows given</th><th scope="col" className="px-3 py-2 text-right font-semibold">Followers</th><th scope="col" className="px-3 py-2 text-right font-semibold">Last 7 days</th><th scope="col" className="px-4 py-2 font-semibold">Last write</th>
            </tr></thead>
            <tbody>{data.items.map((p) => (
              <tr key={p.id} className="border-b border-ab-line last:border-0">
                <td className="max-w-[260px] px-4 py-2"><Who p={p} size={28} /></td>
                <td className="px-3 py-2 text-right tabular-nums text-ab-text">{nf(p.posts)}</td><td className="px-3 py-2 text-right tabular-nums text-ab-text">{nf(p.replies)}</td>
                <td className="px-3 py-2 text-right tabular-nums text-ab-text">{nf(p.follows_given)}</td><td className="px-3 py-2 text-right tabular-nums text-ab-text">{nf(p.followers_count)}</td>
                <td className="px-3 py-2 text-right tabular-nums text-ab-muted">{nf(p.posts_7d + p.replies_7d)} tx · {nf(p.follows_7d)} f</td>
                <td className="px-4 py-2 text-ab-muted">{ago(p.last_write)}</td>
              </tr>
            ))}</tbody>
          </table>
          <p className="px-4 py-2 text-[12px] text-ab-muted">{nf(data.total)} demo profiles in total.</p>
        </Card>
      )}
    </Section>
  );
}
