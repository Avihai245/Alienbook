"use client";
import { useState } from "react";
import { Plus } from "lucide-react";
import { ConfirmDialog } from "@/components/ui/ConfirmDialog";
import { Modal } from "@/components/ui/Modal";
import { toast } from "@/components/ui/toast";
import { deleteAudience, EMPTY_TARGETING, listAudiences, saveAudience, type Audience, type Targeting } from "./api";
import { AudienceFields, describeTargeting } from "./AudienceFields";
import { useBusiness } from "./BusinessShell";
import { btnGhost, btnPrimary, Card, Empty, ErrorBlock, errText, Field, fmtDay, inputCls, Loading, Section, useAsync } from "./ui";

export function AudiencesView() {
  const { ctx, id } = useBusiness();
  const q = useAsync(() => listAudiences(id), [id]);
  const [edit, setEdit] = useState<null | { id: string | null; name: string; t: Targeting }>(null);
  const [del, setDel] = useState<Audience | null>(null);
  const [busy, setBusy] = useState(false), [err, setErr] = useState<string | null>(null);
  const can = ctx.caps.manage_ads && ctx.business.status === "active";
  const save = async () => {
    if (!edit) return;
    setBusy(true); setErr(null);
    try { await saveAudience(id, edit.id, edit.name, edit.t); toast("Audience saved"); setEdit(null); await q.reload(); } catch (e) { setErr(errText(e)); } finally { setBusy(false); }
  };
  const list = q.data ?? [];
  return (
    <Section title="Saved audiences" sub="Reusable targeting for your campaigns. Changing an audience here does not change campaigns that already used it."
      actions={can ? <button className={btnPrimary} onClick={() => { setErr(null); setEdit({ id: null, name: "", t: EMPTY_TARGETING }); }}><Plus className="h-4 w-4" strokeWidth={2.5} />New audience</button> : null}>
      {q.error ? <ErrorBlock error={q.error} onRetry={() => void q.reload()} /> : q.loading && !q.data ? <Loading /> : list.length === 0 ? (
        <Empty title="No saved audiences" body="Save a combination of lineages, communities, hashtags and locations once and reuse it when you create campaigns." />
      ) : (
        <ul className="space-y-2">
          {list.map((a) => (
            <li key={a.id}><Card className="flex flex-wrap items-center gap-3 p-4">
              <div className="min-w-0 flex-1 basis-[220px]"><p className="truncate text-[15px] font-bold text-ab-text">{a.name}</p><p className="break-words text-[13px] text-ab-muted">{describeTargeting(a)} · updated {fmtDay(a.updated_at)}</p></div>
              {can ? <><button className={btnGhost} onClick={() => { setErr(null); setEdit({ id: a.id, name: a.name, t: { species: a.species, communities: a.communities, hashtags: a.hashtags, locations: a.locations } }); }}>Edit</button>
                <button className={btnGhost} onClick={() => setDel(a)}>Delete</button></> : null}
            </Card></li>
          ))}
        </ul>
      )}
      <Modal open={!!edit} onClose={() => setEdit(null)} title={edit?.id ? "Edit audience" : "New audience"}
        footer={<div className="flex items-center justify-end gap-2">{err ? <p role="alert" className="mr-auto text-[13px] text-ab-danger">{err}</p> : null}<button className={btnGhost} onClick={() => setEdit(null)}>Cancel</button><button className={btnPrimary} disabled={busy || !edit?.name.trim()} onClick={save}>Save audience</button></div>}>
        {edit ? <div className="space-y-5 px-4 pb-4"><Field label="Name"><input value={edit.name} maxLength={60} onChange={(e) => setEdit({ ...edit, name: e.target.value })} className={inputCls} /></Field>
          <AudienceFields business={id} value={edit.t} onChange={(t) => setEdit({ ...edit, t })} /></div> : null}
      </Modal>
      <ConfirmDialog open={!!del} onClose={() => setDel(null)} danger title="Delete this audience?" confirmLabel="Delete" body="Campaigns that used it keep their targeting."
        onConfirm={async () => { if (!del) return; try { await deleteAudience(del.id); toast("Audience deleted"); await q.reload(); } catch (e) { toast("That didn't work", errText(e), "error"); } }} />
    </Section>
  );
}
