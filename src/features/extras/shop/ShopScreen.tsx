"use client";
import Link from "next/link";
import { useMemo, useState } from "react";
import { Check, Lock } from "lucide-react";
import { useAuth } from "@/features/auth/AuthProvider";
import { Modal } from "@/components/ui/Modal";
import { ConfirmDialog } from "@/components/ui/ConfirmDialog";
import { EmptyState } from "@/components/ui/EmptyState";
import { toast } from "@/components/ui/toast";
import { errMessage, useAsync } from "@/features/extras/shared/api";
import { ScreenHeader, Skeleton, TabBar, chipCls } from "@/features/extras/shared/ui";
import { listMyInventory, listSpaceItems, purchaseSpaceItem, type SpaceItem } from "./api";

const RARITY: Record<SpaceItem["rarity"], { label: string; color: string; rank: number }> = {
  common: { label: "Common", color: "#9CA3AF", rank: 0 }, rare: { label: "Rare", color: "#38BDF8", rank: 1 }, epic: { label: "Epic", color: "#A855F7", rank: 2 },
  legendary: { label: "Legendary", color: "#F59E0B", rank: 3 }, mythic: { label: "Mythic", color: "#FF44A8", rank: 4 },
};
const ERR: Record<string, string> = {
  insufficient_credits: "Not enough Starseeds for this item.", item_not_found: "That item isn't in the shop any more.",
  item_inactive: "That item isn't available right now.", not_authenticated: "Sign in to acquire items.",
};

export function ShopScreen() {
  const { user, profile, refreshProfile } = useAuth();
  const items = useAsync(listSpaceItems, []);
  const inv = useAsync(() => (user ? listMyInventory() : Promise.resolve([])), [user?.id]);
  const [tab, setTab] = useState<"shop" | "inventory">("shop");
  const [cat, setCat] = useState("all");
  const [rar, setRar] = useState<"all" | SpaceItem["rarity"]>("all");
  const [confirm, setConfirm] = useState<SpaceItem | null>(null);
  const [acquired, setAcquired] = useState<SpaceItem | null>(null);
  const [credits, setCredits] = useState(false);
  const owned = useMemo(() => new Set((inv.data ?? []).map((o) => o.item_id)), [inv.data]);
  const balance = profile?.starseeds_balance ?? 0;
  const cats = useMemo(() => Array.from(new Set((items.data ?? []).map((i) => i.category))), [items.data]);
  const list = (items.data ?? []).filter((i) => (cat === "all" || i.category === cat) && (rar === "all" || i.rarity === rar))
    .sort((a, b) => RARITY[b.rarity].rank - RARITY[a.rarity].rank || a.credit_price - b.credit_price);

  const buy = async (it: SpaceItem) => {
    try {
      const r = await purchaseSpaceItem(it.id);
      if (!r.ok) { toast.error("Couldn't acquire", ERR[r.error ?? ""] ?? "Please try again."); return; }
      if (r.already_owned) { toast("Already yours", `${it.name} is in your inventory.`); }
      else setAcquired(it);
      await Promise.all([refreshProfile(), Promise.resolve(inv.reload())]);
    } catch (e) { toast.error("Couldn't acquire", errMessage(e)); }
  };

  return (
    <main className="@container min-h-screen border-ab-line md:border-x">
      <ScreenHeader title="Shop" sub="Ships, mechs, frames, effects and more for your space">
        {user ? <TabBar label="Shop sections" active={tab} onPick={setTab} tabs={[{ key: "shop", label: "Shop" }, { key: "inventory", label: "Inventory", badge: owned.size || undefined }]} /> : null}
      </ScreenHeader>
      <div className="grid gap-3 p-4 @xl:grid-cols-2">
        <div className="flex items-center gap-3 rounded-2xl border border-ab-line bg-ab-surf p-4">
          <span className="flex h-14 w-14 shrink-0 items-center justify-center rounded-2xl text-[30px]" style={{ background: "#8b93a71f", color: "#8b93a7" }}>🌑</span>
          <div className="min-w-0 flex-1"><p className="text-[12px] font-semibold uppercase tracking-wider text-ab-muted">Your membership</p><p className="truncate text-[20px] font-extrabold" style={{ color: "#8b93a7" }}>Wanderer · Free</p></div>
          <Link href="/membership" className="flex h-9 shrink-0 items-center rounded-full border border-ab-line2 px-4 text-[14px] font-bold text-ab-text hover:bg-ab-text/[0.06]">Plans</Link>
        </div>
        <div className="flex items-center justify-between rounded-2xl border border-ab-line bg-ab-surf p-4">
          <div>
            <p className="text-[12px] font-semibold uppercase tracking-wider text-ab-muted">Starseeds balance</p>
            <p className="text-[28px] font-extrabold tabular-nums text-ab-text">{user ? `${balance.toLocaleString("en-US")} ✦` : "—"}</p>
            <button onClick={() => setCredits(true)} className="mt-1 text-[14px] font-bold text-ab-ink hover:underline">Get more Starseeds</button>
          </div>
          <div className="text-right"><p className="text-[13px] text-ab-muted">Owned</p><p className="text-[20px] font-bold tabular-nums text-ab-text">{user ? owned.size : "—"}</p></div>
        </div>
      </div>

      {tab === "inventory" && user ? <Inventory items={items.data ?? []} owned={inv.data ?? []} loading={inv.loading} onShop={() => setTab("shop")} /> : (
        <>
          <div className="ab-noscroll flex gap-2 overflow-x-auto px-4" role="group" aria-label="Category">
            {["all", ...cats].map((c) => <button key={c} aria-pressed={cat === c} onClick={() => setCat(c)} className={chipCls(cat === c)}>{c === "all" ? "All" : c}</button>)}
          </div>
          <div className="ab-noscroll mt-2 flex gap-2 overflow-x-auto px-4 pb-3" role="group" aria-label="Rarity">
            {(["all", "common", "rare", "epic", "legendary", "mythic"] as const).map((r) => (
              <button key={r} aria-pressed={rar === r} onClick={() => setRar(r)} className={chipCls(rar === r)}>
                {r !== "all" ? <span className="mr-1.5 inline-block h-2 w-2 rounded-full" style={{ background: RARITY[r].color }} /> : null}{r === "all" ? "Any rarity" : RARITY[r].label}
              </button>
            ))}
          </div>
          {items.loading && !items.data ? <div className="grid grid-cols-2 gap-3 px-4 pb-10 @2xl:grid-cols-3 @4xl:grid-cols-4">{Array.from({ length: 8 }, (_, i) => <Skeleton key={i} className="h-60" />)}</div>
            : items.error ? <EmptyState tone="error" title="The shop didn't load" body={items.error} action="Try again" onAction={items.reload} />
            : list.length === 0 ? <p className="px-6 py-12 text-center text-[15px] text-ab-muted">No items match this filter.</p>
            : (
              <div className="grid grid-cols-2 gap-3 px-4 pb-10 @2xl:grid-cols-3 @4xl:grid-cols-4">
                {list.map((i) => {
                  const r = RARITY[i.rarity], mine = owned.has(i.id), afford = balance >= i.credit_price;
                  return (
                    <div key={i.id} className="flex min-w-0 flex-col rounded-2xl border bg-ab-surf p-3" style={{ borderColor: r.color + "55" }}>
                      <div className="flex items-center justify-between"><span className="rounded-full px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider" style={{ background: r.color + "22", color: r.color }}>{r.label}</span><span className="truncate pl-2 text-[11px] text-ab-muted">{i.category}</span></div>
                      <div className="mt-2 flex h-24 items-center justify-center rounded-xl text-[48px]" style={{ background: `radial-gradient(circle at 50% 40%, ${r.color}40, ${r.color}0d 70%)` }} aria-hidden>{i.emoji ?? "✦"}</div>
                      <p className="mt-2.5 truncate text-[15px] font-bold text-ab-text">{i.name}</p>
                      <p className="mt-1 line-clamp-2 flex-1 text-[12px] leading-4 text-ab-muted">{i.description ?? ""}</p>
                      <div className="mt-3 flex items-center justify-between gap-2">
                        <span className="text-[15px] font-extrabold tabular-nums text-ab-text">{i.credit_price.toLocaleString("en-US")} ✦</span>
                        {mine ? <span className="flex items-center gap-1 text-[13px] font-bold text-ab-ink"><Check className="h-4 w-4" strokeWidth={2.5} />Owned</span>
                          : !user ? <Link href="/auth?next=/shop" className="flex h-8 items-center rounded-full bg-ab-accent px-4 text-[14px] font-bold text-ab-onaccent">Sign in</Link>
                          : <button onClick={() => setConfirm(i)} disabled={!afford} title={afford ? undefined : `You need ${(i.credit_price - balance).toLocaleString("en-US")} more ✦`}
                              className="flex h-8 items-center gap-1 rounded-full bg-ab-accent px-4 text-[14px] font-bold text-ab-onaccent hover:bg-ab-accent-hover disabled:cursor-not-allowed disabled:bg-ab-surf2 disabled:text-ab-muted">
                              {afford ? "Acquire" : <><Lock className="h-3.5 w-3.5" strokeWidth={2.25} />{(i.credit_price - balance).toLocaleString("en-US")} more</>}</button>}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
        </>
      )}

      <ConfirmDialog open={!!confirm} onClose={() => setConfirm(null)} title={confirm ? `Acquire ${confirm.name}?` : ""}
        body={confirm ? `${confirm.credit_price.toLocaleString("en-US")} ✦ will be taken from your balance of ${balance.toLocaleString("en-US")} ✦.` : undefined}
        confirmLabel="Acquire" onConfirm={async () => { if (confirm) await buy(confirm); }} />

      <Modal open={!!acquired} onClose={() => setAcquired(null)} title="Frequency acquired" width={420}>
        {acquired ? (
          <div className="px-6 pb-8 pt-2 text-center">
            <div className="mx-auto flex h-28 w-28 items-center justify-center rounded-3xl text-[60px]" style={{ background: `radial-gradient(circle, ${RARITY[acquired.rarity].color}55, transparent 70%)` }} aria-hidden>{acquired.emoji ?? "✦"}</div>
            <p className="mt-3 text-[12px] font-bold uppercase tracking-wider" style={{ color: RARITY[acquired.rarity].color }}>{RARITY[acquired.rarity].label}</p>
            <p className="mt-1 text-[22px] font-extrabold text-ab-text">{acquired.name}</p>
            <p className="mt-1 text-[15px] text-ab-muted">{acquired.name} was added to your inventory.</p>
            <button autoFocus onClick={() => setAcquired(null)} className="mt-6 h-11 w-full rounded-full bg-ab-accent text-[15px] font-bold text-ab-onaccent hover:bg-ab-accent-hover">Done</button>
          </div>
        ) : null}
      </Modal>

      <Modal open={credits} onClose={() => setCredits(false)} title="Starseeds" width={460}>
        <div className="px-6 pb-8 pt-2">
          <p className="text-[15px] leading-6 text-ab-text">Balance <b>{user ? `${balance.toLocaleString("en-US")} ✦` : "—"}</b>. Starseeds unlock items, channels and awards.</p>
          <div className="mt-4 rounded-2xl border border-ab-line bg-ab-surf p-4">
            <p className="text-[15px] font-bold text-ab-text">Buying Starseeds isn&apos;t available</p>
            <p className="mt-1 text-[14px] leading-5 text-ab-muted">Payments aren&apos;t connected, so Starseeds can&apos;t be bought with money and nothing is ever charged here.</p>
          </div>
          <p className="mt-4 text-[14px] leading-5 text-ab-muted">You can earn Starseeds by completing missions: posting, returning each day, connecting with beings and inviting friends.</p>
          <Link href="/games?tab=missions" className="mt-5 flex h-11 w-full items-center justify-center rounded-full bg-ab-accent text-[15px] font-bold text-ab-onaccent hover:bg-ab-accent-hover">See missions</Link>
        </div>
      </Modal>
    </main>
  );
}

function Inventory({ items, owned, loading, onShop }: { items: SpaceItem[]; owned: { item_id: string; acquired_at: string }[]; loading: boolean; onShop: () => void }) {
  const byId = new Map(items.map((i) => [i.id, i]));
  if (loading && !owned.length) return <div className="space-y-2 p-4">{[0, 1, 2].map((i) => <Skeleton key={i} className="h-16" />)}</div>;
  if (!owned.length) return <EmptyState title="Your inventory is empty" body="Items you acquire with Starseeds are kept here." action="Browse the shop" onAction={onShop} />;
  return (
    <ul className="divide-y divide-ab-line border-t border-ab-line">
      {owned.map((o) => {
        const it = byId.get(o.item_id);
        const r = it ? RARITY[it.rarity] : null;
        return (
          <li key={o.item_id} className="flex items-center gap-3 px-4 py-3">
            <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl text-[26px]" style={{ background: (r?.color ?? "#9CA3AF") + "22" }} aria-hidden>{it?.emoji ?? "✦"}</span>
            <div className="min-w-0 flex-1"><p className="truncate text-[15px] font-bold text-ab-text">{it?.name ?? o.item_id}</p><p className="text-[13px] text-ab-muted">{r?.label ?? ""}{it ? ` · ${it.category}` : ""}</p></div>
            <p className="shrink-0 text-[12px] text-ab-muted">{new Date(o.acquired_at).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" })}</p>
          </li>
        );
      })}
    </ul>
  );
}
