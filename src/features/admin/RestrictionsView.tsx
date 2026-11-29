"use client";
import { useState } from "react";
import { Spinner } from "@/components/ui/Spinner";
import { toast } from "@/components/ui/toast";
import { useAdmin } from "./AdminShell";
import { listRestrictions, setAccountStatus } from "./api";
import { ReachLiftDialog, reachLabel } from "./reach";
import { Card, Chips, Empty, ErrorBlock, Loading, NoAccess, Pill, ReasonDialog, Who, ago, btnGhost, fmtDateTime, useAsync } from "./ui";
import type { Restriction, RestrictionKind, RestrictionList } from "./types";

const KINDS: { key: RestrictionKind; label: string }[] = [
  { key: "all", label: "All" }, { key: "suspended", label: "Suspended" }, { key: "banned", label: "Banned" }, { key: "reach", label: "Reduced reach" },
];

export function RestrictionsView() {
  const { can } = useAdmin();
  const allowed = can("restrictions");
  const [kind, setKind] = useState<RestrictionKind>("all");
  const { data, setData, error, reload } = useAsync<RestrictionList | null>(() => (allowed ? listRestrictions(kind) : Promise.resolve(null)), [kind, allowed]);
  const [more, setMore] = useState(false);
  const [lift, setLift] = useState<Restriction | null>(null);
  if (!allowed) return <NoAccess what="account restrictions" />;

  const canLift = (r: Restriction) => (r.kind === "reach" ? can("reach") : r.kind === "banned" ? can("ban") : can("suspend"));
  const loadMore = async () => {
    if (!data?.next) return; setMore(true);
    try { const r = await listRestrictions(kind, null, data.next.offset); setData({ ...r, items: [...data.items, ...r.items] }); } catch (e) { toast.error("Couldn't load more", (e as { message?: string })?.message); } finally { setMore(false); }
  };
  const being = lift?.being;

  return (
    <div>
      <p className="text-[13px] leading-5 text-ab-muted">
        Every account that is currently limited: suspended (temporary, cannot sign in), banned, or with reduced reach (stays active, recommended less widely, and is told so).
        New restrictions are applied from a being&apos;s page or while resolving a report; lifting one here is audited and the being is notified.
      </p>
      <div className="mt-3"><Chips label="Restriction type" options={KINDS} value={kind} onChange={setKind} counts={data?.counts} /></div>
      <div className="mt-4">
        {error ? <ErrorBlock error={error} onRetry={reload} /> : !data ? <Loading rows={4} /> : data.items.length === 0 ? (
          <Empty title="No restricted accounts" body={kind === "all" ? "Nobody is suspended, banned or reach-limited right now." : "Nothing of this type right now."} />
        ) : (
          <>
            <ul className="space-y-2">
              {data.items.map((r) => (
                <Card as="li" key={r.kind + (r.being?.id ?? "")} className="p-4">
                  <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
                    <div className="min-w-0">
                      <Who p={r.being} />
                      <div className="mt-2 flex flex-wrap items-center gap-2">
                        <Pill tone={r.kind === "banned" ? "danger" : "warn"}>{r.kind === "reach" ? `Reduced reach · ${reachLabel(r.multiplier)}` : r.kind === "banned" ? "Banned" : "Suspended"}</Pill>
                        <span className="text-[13px] text-ab-muted">
                          {r.kind === "banned" ? "no expiry" : r.expires_at ? `until ${fmtDateTime(r.expires_at)} (${ago(r.expires_at)})` : "until lifted"}
                        </span>
                      </div>
                      <p className="mt-2 break-words text-[14px] leading-5 text-ab-text">{r.reason ?? <span className="text-ab-muted">No reason recorded.</span>}</p>
                      <p className="mt-1 text-[12px] text-ab-muted">{r.set_by ? `by @${r.set_by}` : "actor not recorded"}{r.set_at ? ` · ${fmtDateTime(r.set_at)}` : ""}</p>
                    </div>
                    {r.being && canLift(r) ? <button className={btnGhost} onClick={() => setLift(r)}>{r.kind === "reach" ? "Restore full reach" : "Restore account"}</button> : null}
                  </div>
                </Card>
              ))}
            </ul>
            {data.next ? <div className="mt-4 flex justify-center"><button onClick={loadMore} disabled={more} className={btnGhost}>{more ? <Spinner size={5} /> : "Load more"}</button></div> : null}
          </>
        )}
      </div>
      {being && lift?.kind === "reach" ? (
        <ReachLiftDialog open onClose={() => setLift(null)} id={being.id} handle={being.handle} onDone={async () => { toast("Full reach restored"); await reload(); }} />
      ) : being && lift ? (
        <ReasonDialog open onClose={() => setLift(null)} title={`Restore @${being.handle}`} confirmLabel="Restore account" reasonLabel="Note for the audit log"
          body={lift.kind === "banned" ? "Lifts the ban. The being can sign in again and is notified." : "Ends the suspension now. The being can sign in again and is notified."}
          onConfirm={async (reason) => { await setAccountStatus(being.id, "active", null, reason || null); toast("Account restored"); await reload(); }} />
      ) : null}
    </div>
  );
}
