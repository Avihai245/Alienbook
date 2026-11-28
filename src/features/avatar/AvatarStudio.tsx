"use client";
// Avatar Studio — port of the repo's src/routes/avatar.tsx (the "Illustrated character" tab of /avatar),
// with real persistence: the design is saved to public.avatars (follows the being across devices) and
// "Set as profile picture" uploads a client-rendered PNG and writes profiles.avatar_url.
import Link from "next/link";
import { useCallback, useEffect, useMemo, useRef, useState, type CSSProperties, type ReactNode } from "react";
import { Download, Share2, Check, Sparkles, Save, UserCircle2, ScanFace, Palette, ShieldCheck, Library, Wand2 } from "lucide-react";
import { useAuth } from "@/features/auth/AuthProvider";
import { AlienSpeciesAvatar } from "@/features/species/AlienSpeciesAvatar";
import { SpeciesBadge } from "@/features/species/SpeciesBadge";
import { DB_SPECIES } from "@/features/species/tribes";
import {
  SPECIES, SPECIES_LIST, AURA_COLORS_LIST, BACKGROUNDS, MARKINGS, EXPRESSIONS, AURA_INTENSITIES, AURA_FX, FRAMES,
  loadAvatarConfig, saveAvatarConfig, defaultAvatarConfig, randomAvatarConfig,
  type AvatarConfig, type SpeciesKey, type FrameKey,
} from "@/features/species/species";
import { updateMyProfile } from "@/lib/api";
import { toast } from "@/components/ui/toast";
import { Spinner } from "@/components/ui/Spinner";
import { formatRelative, useNow } from "@/lib/format";
import { siteUrl } from "@/lib/site";
import type { AppError } from "@/lib/errors";
import { configFromSaved, getSavedAvatar, saveAvatarDesign, uploadAvatarImage } from "./api";
import { renderPortraitPng } from "./export";

const TABS = ["Body", "Expression", "Accessories", "Backdrop", "Markings", "Frame"] as const;
type Tab = (typeof TABS)[number];

// Cosmetic gear drawn by AlienSpeciesAvatar. There is no paid catalogue behind these yet, so every
// item is available; nothing here pretends to be bought or owned.
const ACCESSORY_CATALOG: Record<"head" | "face" | "body", { id: string; name: string }[]> = {
  head: [
    { id: "antenna", name: "Arcturian Antenna" }, { id: "crown", name: "Pleiadian Crown" }, { id: "halo", name: "Astral Halo" },
    { id: "star-ring", name: "Star Council Ring" }, { id: "horns", name: "Draconian Horns" }, { id: "circlet", name: "Sirian Circlet" },
    { id: "laurel", name: "Lyran Laurel" }, { id: "veil", name: "Andromedan Veil" },
  ],
  face: [
    { id: "visor", name: "Cosmic Visor" }, { id: "eye-lens", name: "Sirian Eye Lens" }, { id: "face-lens", name: "Oracle Lens" },
    { id: "thirdeye", name: "Awakened Third Eye" }, { id: "mask", name: "Star Mask" }, { id: "glyph-tear", name: "Glyph Tear" },
  ],
  body: [
    { id: "collar", name: "Glowing Collar" }, { id: "armor", name: "Star Armor Plate" }, { id: "energy-tail", name: "Energy Tail" },
    { id: "wings", name: "Astral Wings" }, { id: "cape", name: "Void Cape" }, { id: "medallion", name: "Council Medallion" },
  ],
};
const SLOT_OF: Record<string, "head" | "face" | "body"> = {};
(Object.keys(ACCESSORY_CATALOG) as ("head" | "face" | "body")[]).forEach((slot) => ACCESSORY_CATALOG[slot].forEach((i) => (SLOT_OF[i.id] = slot)));

const ACTIVE = { borderColor: "#d3f82b", boxShadow: "0 0 16px rgba(211, 248, 43,0.4)" } as const;
const IDLE = { borderColor: "rgba(122,92,255,0.25)", boxShadow: "none" } as const;

export function frameStyleFor(frame: FrameKey, aura: string): CSSProperties | null {
  switch (frame) {
    case "hex": return { border: `3px solid ${aura}`, clipPath: "polygon(50% 0,100% 25%,100% 75%,50% 100%,0 75%,0 25%)", boxShadow: `0 0 24px ${aura}88 inset` };
    case "ornate": return { border: `6px double ${aura}`, boxShadow: `0 0 30px ${aura}55 inset, 0 0 30px ${aura}55` };
    case "cosmic-ring": return { border: `2px solid ${aura}88`, boxShadow: `0 0 0 8px ${aura}22, 0 0 40px ${aura}77` };
    case "holo": return { background: `repeating-linear-gradient(45deg, ${aura}22 0 4px, transparent 4px 12px)`, border: `2px dashed ${aura}`, mixBlendMode: "screen" };
    case "runic": return { border: `3px solid ${aura}`, boxShadow: `0 0 20px ${aura}77 inset`, outline: `2px dotted ${aura}aa`, outlineOffset: 4 };
    // The design used a transparent padding-box layer, which let the conic gradient cover the whole card;
    // a mask keeps it to the 2px ring.
    case "prism": return {
      border: "2px solid transparent", background: `conic-gradient(from 0deg, ${aura}, #ff2ebe, #7a5cff, #20f6d3, ${aura}) border-box`,
      WebkitMask: "linear-gradient(#000 0 0) padding-box, linear-gradient(#000 0 0)", WebkitMaskComposite: "xor",
      mask: "linear-gradient(#000 0 0) padding-box exclude, linear-gradient(#000 0 0)",
    };
    default: return null;
  }
}

function SectionLabel({ children }: { children: ReactNode }) {
  return <p className="mb-2 text-xs font-bold uppercase tracking-wide text-muted-foreground">{children}</p>;
}

/** Deterministic design code (FNV-1a over every dial), shown so two designs can be told apart. */
function designCode(handle: string, c: AvatarConfig) {
  const stamp = `${handle}|${c.species}|${c.auraColor}|${c.skinVariant}|${c.eyeStyle}|${c.marking}|${c.expression}|${c.auraIntensity}|${c.auraFx}|${c.frame}|${c.background}|${c.accessories.slice().sort().join(",")}`;
  let h = 2166136261;
  for (let i = 0; i < stamp.length; i++) { h ^= stamp.charCodeAt(i); h = Math.imul(h, 16777619); }
  return (h >>> 0).toString(36).toUpperCase().padStart(7, "0").slice(0, 7);
}

export function AvatarTabBar({ tab, onTab }: { tab: "photo" | "illustrated"; onTab: (t: "photo" | "illustrated") => void }) {
  const cls = (on: boolean) => `flex h-9 items-center justify-center gap-1.5 rounded-full text-[14px] font-bold transition-colors ${on ? "bg-ab-text text-ab-bg" : "text-ab-muted hover:text-ab-text"}`;
  return (
    <div className="sticky top-[53px] z-30 flex items-center justify-center gap-3 border-b border-ab-line bg-ab-bg/90 px-3 py-2 backdrop-blur-xl md:top-0">
      <div role="tablist" aria-label="Avatar type" className="grid w-full max-w-[560px] grid-cols-2 gap-1 rounded-full border border-ab-line bg-ab-surf p-1">
        <button role="tab" aria-selected={tab === "photo"} onClick={() => onTab("photo")} className={cls(tab === "photo")}><ScanFace className="h-4 w-4" strokeWidth={1.75} />My photo, transformed</button>
        <button role="tab" aria-selected={tab === "illustrated"} onClick={() => onTab("illustrated")} className={cls(tab === "illustrated")}><Palette className="h-4 w-4" strokeWidth={1.75} />Illustrated character</button>
      </div>
    </div>
  );
}

/** The design's DNA Portrait Studio needs a server-side image model that is not deployed. */
export function PhotoPortraitUnavailable({ onIllustrated }: { onIllustrated: () => void }) {
  return (
    <div className="mx-auto max-w-[620px] px-5 py-12">
      <span className="flex h-16 w-16 items-center justify-center rounded-full bg-ab-accent/15 text-ab-ink"><ScanFace className="h-8 w-8" strokeWidth={1.75} /></span>
      <h1 className="mt-5 text-[31px] font-extrabold leading-9 tracking-[-0.02em] text-ab-text">AI portraits aren&apos;t available yet</h1>
      <p className="mt-2 text-[15px] leading-[22px] text-ab-text2">
        Turning a photo of you into a lineage portrait needs a secure image-generation service with moderation and fair-use limits.
        That service isn&apos;t running yet, so this studio is switched off instead of pretending.
      </p>
      <ul className="mt-5 space-y-2.5 text-[14px] leading-5 text-ab-text2">
        <li className="flex gap-2.5"><ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-ab-ink" strokeWidth={2} />We never ask you for your own AI keys, and no photo is uploaded from this page.</li>
        <li className="flex gap-2.5"><ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-ab-ink" strokeWidth={2} />When it launches, it will only ever transform a photo you take or upload of yourself.</li>
      </ul>
      <div className="mt-7 flex flex-wrap gap-2">
        <button onClick={onIllustrated} className="inline-flex h-11 items-center gap-2 rounded-full bg-ab-accent px-6 text-[15px] font-bold text-ab-onaccent hover:bg-ab-accent-hover"><Palette className="h-4 w-4" strokeWidth={2} />Design an illustrated character</button>
        <Link href="/studio" className="inline-flex h-11 items-center gap-2 rounded-full border border-ab-line2 px-5 text-[15px] font-bold text-ab-text hover:bg-ab-text/[0.06]"><Wand2 className="h-4 w-4" strokeWidth={2} />Open Being Studio</Link>
      </div>
    </div>
  );
}

export function AvatarStudio() {
  const { user, profile, refreshProfile, loading: authLoading } = useAuth();
  const now = useNow();
  const [tab, setTab] = useState<Tab>("Body");
  const [config, setConfig] = useState<AvatarConfig>(() => defaultAvatarConfig("lyran"));
  const [hydrated, setHydrated] = useState(false);
  const [savedAt, setSavedAt] = useState<string | null>(null);
  const [dirty, setDirty] = useState(false);
  const [busy, setBusy] = useState<null | "save" | "profile" | "export">(null);
  const [loadErr, setLoadErr] = useState<string | null>(null);
  const portraitRef = useRef<HTMLDivElement>(null);

  // Hydrate: account design → this device's draft → profile species. ?species= preselects a lineage.
  useEffect(() => {
    if (authLoading) return;
    let alive = true;
    (async () => {
      const q = typeof window !== "undefined" ? new URLSearchParams(window.location.search).get("species") : null;
      const draft = loadAvatarConfig();
      let base: AvatarConfig | null = null;
      if (user) {
        try {
          const row = await getSavedAvatar(user.id);
          if (row) { base = configFromSaved(row); setSavedAt(row.generated_at); }
        } catch (e) { setLoadErr((e as AppError).message); }
      }
      if (!alive) return;
      const profileSpecies = profile?.species && SPECIES[profile.species as SpeciesKey] ? (profile.species as SpeciesKey) : null;
      let next = base ?? draft ?? defaultAvatarConfig(profileSpecies ?? "lyran");
      if (!base && !draft && profile?.aura_color && /^#[0-9a-f]{6}$/i.test(profile.aura_color)) next = { ...next, auraColor: profile.aura_color };
      if (q && SPECIES[q as SpeciesKey] && q !== next.species) { next = { ...next, species: q as SpeciesKey, eyeStyle: SPECIES[q as SpeciesKey].eyeStyles[0].key }; setDirty(true); }
      setConfig(next);
      setHydrated(true);
    })();
    return () => { alive = false; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [authLoading, user?.id]);

  const update = useCallback((patch: Partial<AvatarConfig>) => {
    setConfig((c) => { const next = { ...c, ...patch }; saveAvatarConfig(next); return next; });
    setDirty(true);
  }, []);

  const info = SPECIES[config.species];
  const displayName = profile?.display_name ?? "Galactic Traveler";
  const handle = profile?.handle ?? "traveler";
  const dimension = profile?.dimension_tier ? `${profile.dimension_tier}D` : null;
  const code = useMemo(() => designCode(handle, config), [handle, config]);
  const dials = [config.marking !== "none", config.auraFx !== "none", config.frame !== "none", config.expression !== "serene", config.accessories.length > 0, config.background !== "deep-space"].filter(Boolean).length;

  function toggleAccessory(id: string) {
    const slot = SLOT_OF[id];
    const already = config.accessories.includes(id);
    const withoutSlot = config.accessories.filter((a) => SLOT_OF[a] !== slot);
    update({ accessories: already ? config.accessories.filter((a) => a !== id) : [...withoutSlot, id] });
  }

  async function renderPng() {
    const svg = portraitRef.current?.querySelector("svg");
    if (!svg) throw new Error("portrait_not_ready");
    return renderPortraitPng(config, svg as SVGSVGElement, 1024);
  }

  function requireUser(what: string) {
    if (user) return true;
    toast("Sign in first", `Sign in to ${what}.`);
    return false;
  }

  async function saveDesign() {
    if (!requireUser("save your design to your account")) return;
    setBusy("save");
    try {
      const row = await saveAvatarDesign(config);
      setSavedAt(row.generated_at); setDirty(false);
      toast("Design saved", `Design #${code} is stored on your account.`);
    } catch (e) { toast.error("Couldn't save your design", (e as AppError).message); }
    finally { setBusy(null); }
  }

  async function exportPortrait() {
    setBusy("export");
    try {
      const blob = await renderPng();
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.download = `alienbook-${handle}-${code}.png`; a.href = url; a.click();
      setTimeout(() => URL.revokeObjectURL(url), 2000);
      toast("Portrait exported");
    } catch { toast.error("Export failed", "Your browser couldn't render the portrait."); }
    finally { setBusy(null); }
  }

  async function setAsProfilePicture() {
    if (!user || !requireUser("set your profile picture")) return;
    setBusy("profile");
    try {
      const blob = await renderPng();
      const url = await uploadAvatarImage(user.id, blob);
      // profiles.species is a fixed 9-lineage list; the other studio lineages keep the being's declared species.
      const dbSpecies = (DB_SPECIES as readonly string[]).includes(config.species) ? config.species : undefined;
      await updateMyProfile(user.id, { avatar_url: url, aura_color: config.auraColor, ...(dbSpecies ? { species: dbSpecies } : {}) });
      const row = await saveAvatarDesign(config, url);
      setSavedAt(row.generated_at); setDirty(false);
      await refreshProfile();
      toast("Profile picture updated", dbSpecies || !profile?.species ? "Your new portrait is live across Alienbook." : `Portrait set. Your profile lineage stays ${profile.species}.`);
    } catch (e) {
      toast.error("Couldn't update your profile picture", (e as AppError).message ?? "Please try again.");
    } finally { setBusy(null); }
  }

  async function share() {
    const link = profile ? `${siteUrl()}/profile/${profile.handle}` : `${siteUrl()}/avatar`;
    try { await navigator.clipboard.writeText(link); toast("Link copied", link); } catch { toast.error("Couldn't copy the link"); }
  }

  const frameCss = frameStyleFor(config.frame, config.auraColor);
  const bgCss = BACKGROUNDS.find((b) => b.key === config.background)?.css;
  const avatarProps = {
    species: config.species, auraColor: config.auraColor, skinVariant: config.skinVariant, eyeStyle: config.eyeStyle,
    marking: config.marking, accessories: config.accessories, expression: config.expression,
    auraIntensity: config.auraIntensity, auraFx: config.auraFx,
  };
  const btnBase = "inline-flex items-center gap-2 rounded-full px-5 py-2.5 text-sm font-bold transition disabled:opacity-60";

  if (!hydrated) {
    return (
      <div className="mx-auto max-w-6xl px-4 py-8" aria-busy="true">
        <div className="ab-skeleton h-9 w-56 rounded-lg" />
        <div className="mt-6 grid grid-cols-1 gap-6 lg:grid-cols-[2fr_3fr]">
          <div className="ab-skeleton mx-auto h-[540px] w-full max-w-[340px] rounded-[26px]" />
          <div className="ab-skeleton h-[540px] rounded-3xl" />
        </div>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-6xl px-4 py-8">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="min-w-0">
          <h1 className="font-display text-3xl font-bold text-gradient-neon">Avatar Studio</h1>
          <p className="mt-1 text-sm text-muted-foreground">Craft a portrait no one else in the galaxy has. Every dial matters.</p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Link href="/species" className="inline-flex items-center gap-2 rounded-full border border-border bg-card px-4 py-2 text-sm font-semibold text-foreground hover:bg-ab-text/[0.06]"><Library className="h-4 w-4" />Lineages</Link>
          <button
            onClick={() => { const rolled = randomAvatarConfig(config.species); setConfig(rolled); saveAvatarConfig(rolled); setDirty(true); toast("New combination rolled"); }}
            className="inline-flex items-center gap-2 rounded-full border border-primary/40 bg-primary/10 px-4 py-2 text-sm font-semibold text-ab-ink"
          ><Sparkles className="h-4 w-4" /> Unique Me</button>
        </div>
      </div>
      {loadErr ? <p role="alert" className="mt-4 rounded-xl border border-ab-danger/40 bg-ab-danger/10 px-3 py-2 text-[13px] text-ab-danger">Couldn&apos;t load your saved design: {loadErr}</p> : null}

      <div className="mt-6 grid grid-cols-1 gap-6 lg:grid-cols-[2fr_3fr]">
        {/* LEFT — live card + actions */}
        <div className="min-w-0 space-y-4">
          <div className="relative mx-auto w-full max-w-[340px]">
            <div className="pointer-events-none absolute -inset-[3px] rounded-[28px] opacity-90" style={{ background: `conic-gradient(from 0deg, ${config.auraColor}, #ff2ebe, #7a5cff, #20f6d3, ${config.auraColor})`, filter: "blur(0.5px)" }} />
            <div className="relative flex min-h-[540px] flex-col overflow-hidden rounded-[26px] border p-5" style={{ borderColor: `${config.auraColor}66`, boxShadow: `0 20px 60px -20px ${config.auraColor}88, 0 0 60px ${config.auraColor}33`, background: bgCss }}>
              <div className="flex items-center justify-between text-white/90">
                <div className="flex items-center gap-1.5">
                  <span className="inline-block h-2 w-2 rounded-full" style={{ background: config.auraColor, boxShadow: `0 0 10px ${config.auraColor}` }} />
                  <span className="text-[10px] font-bold tracking-[0.28em]">ALIENBOOK</span>
                </div>
                <span className="rounded-full border border-white/25 bg-black/30 px-2 py-0.5 text-[9px] font-semibold tracking-widest text-white/80 backdrop-blur">#{code}</span>
              </div>
              <div className="mt-2 flex items-center gap-2">
                <span className="rounded-full px-2 py-0.5 text-[9px] font-bold uppercase tracking-widest" style={{ background: "#d3f82b22", color: "#d3f82b", border: "1px solid #d3f82b66" }}>{dials} of 6 dials tuned</span>
              </div>
              <div ref={portraitRef} className="relative mt-3 flex flex-1 items-center justify-center">
                <div className="pointer-events-none absolute inset-0 rounded-full opacity-40" style={{ background: `radial-gradient(circle at 50% 50%, ${config.auraColor}22 0%, transparent 60%)` }} />
                <AlienSpeciesAvatar {...avatarProps} size="xl" />
              </div>
              <div className="mt-4 rounded-2xl border border-white/10 bg-black/30 p-3 backdrop-blur">
                <h2 className="truncate font-display text-xl font-bold text-white drop-shadow">{displayName}</h2>
                <p className="text-xs text-white/70">@{handle}</p>
                <div className="mt-2 flex flex-wrap items-center gap-1.5">
                  <SpeciesBadge species={config.species} size="sm" />
                  {dimension ? <span className="rounded-full px-2 py-0.5 text-[10px] font-semibold" style={{ background: "#d3f82b22", color: "#d3f82b", border: "1px solid #d3f82b55" }}>Dimension {dimension}</span> : null}
                  <span className="ml-auto font-mono text-[9px] uppercase tracking-widest text-white/50">{info.name.slice(0, 3)} · {config.expression.slice(0, 3)}</span>
                </div>
                {config.tagline ? <p className="mt-2 break-words text-[11px] italic text-white/70">&ldquo;{config.tagline}&rdquo;</p> : null}
              </div>
              <div className="pointer-events-none absolute inset-0 rounded-[26px] mix-blend-screen" style={{ background: `linear-gradient(115deg, transparent 30%, ${config.auraColor}22 45%, #ffffff33 50%, ${config.auraColor}22 55%, transparent 70%)`, opacity: 0.55 }} />
              {frameCss ? <div className="pointer-events-none absolute inset-0 rounded-[26px]" style={frameCss} /> : null}
            </div>
          </div>

          <label className="block">
            <span className="sr-only">Tagline</span>
            <input type="text" maxLength={64} value={config.tagline ?? ""} onChange={(e) => update({ tagline: e.target.value })} placeholder="Add a cosmic tagline (optional)"
              className="w-full rounded-xl border border-border bg-card px-3 py-2 text-sm text-foreground placeholder:text-muted-foreground focus:border-ab-accent focus:outline-none" />
          </label>

          <div className="flex flex-wrap justify-center gap-2">
            <button onClick={saveDesign} disabled={!!busy} className={`${btnBase} bg-ab-accent text-ab-onaccent hover:bg-ab-accent-hover`}>
              {busy === "save" ? <Spinner size={5} label="Saving" /> : <Save className="h-4 w-4" />} {busy === "save" ? "Saving…" : "Save design"}
            </button>
            <button onClick={setAsProfilePicture} disabled={!!busy || !user} title={user ? "Use this portrait as your profile picture" : "Sign in to update your profile picture"}
              className={`${btnBase} border border-primary/40 bg-primary/10 font-semibold text-ab-ink`}>
              {busy === "profile" ? <Spinner size={5} label="Setting profile picture" /> : <UserCircle2 className="h-4 w-4" />} {busy === "profile" ? "Setting…" : "Set as profile picture"}
            </button>
            <button onClick={exportPortrait} disabled={!!busy} className={`${btnBase} border border-border bg-card px-4 font-semibold text-foreground`}><Download className="h-4 w-4" /> Export</button>
            <button onClick={share} className={`${btnBase} border border-border bg-card px-4 font-semibold text-foreground`}><Share2 className="h-4 w-4" /> Share</button>
          </div>
          <p className="text-center text-[11px] text-muted-foreground" aria-live="polite">
            {!user ? <>Designing on this device. <Link href="/auth?next=/avatar" className="font-semibold text-ab-ink underline underline-offset-2">Sign in</Link> to save it to your account.</>
              : savedAt ? <>{dirty ? "Unsaved changes · " : ""}Saved to your account · {formatRelative(savedAt, now)} · Design #{code}</>
              : <>Not saved to your account yet · Design #{code}</>}
          </p>
        </div>

        {/* RIGHT — customization tabs */}
        <div className="min-w-0 rounded-3xl border border-border bg-card/60 p-5 backdrop-blur">
          <div role="tablist" aria-label="Customize" className="ab-noscroll flex gap-2 overflow-x-auto border-b border-border">
            {TABS.map((t) => (
              <button key={t} role="tab" aria-selected={tab === t} onClick={() => setTab(t)}
                className={`shrink-0 px-3 py-2.5 text-sm font-semibold transition ${tab === t ? "border-b-2 border-primary text-ab-ink" : "text-muted-foreground hover:text-foreground"}`}>{t}</button>
            ))}
          </div>

          {tab === "Body" && (
            <div className="mt-5 space-y-6">
              <div>
                <SectionLabel>Species</SectionLabel>
                <div className="grid grid-cols-3 gap-2 sm:grid-cols-4">
                  {SPECIES_LIST.map((s) => {
                    const on = config.species === s.key;
                    return (
                      <button key={s.key} aria-pressed={on} onClick={() => update({ species: s.key, eyeStyle: SPECIES[s.key].eyeStyles[0].key })}
                        className="flex min-w-0 flex-col items-center gap-1 rounded-xl border p-2 transition" style={on ? ACTIVE : IDLE}>
                        <span className="h-[60px] w-[60px]"><AlienSpeciesAvatar species={s.key} auraColor={config.auraColor} size="md" /></span>
                        <span className="w-full truncate text-center text-[10px] font-semibold text-foreground">{s.name}</span>
                      </button>
                    );
                  })}
                </div>
              </div>
              <div>
                <SectionLabel>Skin Tone</SectionLabel>
                <div className="flex flex-wrap gap-3">
                  {info.skinVariants.map((hex, i) => {
                    const on = config.skinVariant === i;
                    return <button key={hex + i} aria-pressed={on} aria-label={`Skin variant ${i + 1}`} onClick={() => update({ skinVariant: i })} className="h-11 w-11 rounded-full transition-all"
                      style={{ background: hex, border: on ? "3px solid #d3f82b" : "3px solid transparent", boxShadow: on ? `0 0 16px ${hex}` : "none", transform: on ? "scale(1.1)" : "scale(1)" }} />;
                  })}
                </div>
                <p className="mt-1 text-[11px] text-muted-foreground">Dark → Natural → Light → Neon → Metallic</p>
              </div>
              <div>
                <SectionLabel>Eye Style</SectionLabel>
                <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
                  {info.eyeStyles.map((e) => (
                    <button key={e.key} aria-pressed={config.eyeStyle === e.key} onClick={() => update({ eyeStyle: e.key })} className="rounded-xl border p-2 text-center text-[11px] font-semibold text-foreground transition" style={config.eyeStyle === e.key ? ACTIVE : IDLE}>{e.label}</button>
                  ))}
                </div>
              </div>
              <div>
                <SectionLabel>Aura Color</SectionLabel>
                <div className="flex flex-wrap gap-3">
                  {AURA_COLORS_LIST.map((col) => {
                    const on = config.auraColor.toLowerCase() === col.hex.toLowerCase();
                    return <button key={col.hex} aria-pressed={on} aria-label={col.name} onClick={() => update({ auraColor: col.hex })} className="h-10 w-10 rounded-full transition-all"
                      style={{ background: col.hex, border: on ? "3px solid #fff" : "3px solid transparent", boxShadow: `0 0 ${on ? 20 : 8}px ${col.hex}`, transform: on ? "scale(1.12)" : "scale(1)" }} />;
                  })}
                </div>
              </div>
              <div>
                <SectionLabel>Aura Intensity</SectionLabel>
                <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
                  {AURA_INTENSITIES.map((a) => <button key={a.key} aria-pressed={config.auraIntensity === a.key} onClick={() => update({ auraIntensity: a.key })} className="rounded-xl border p-2 text-[11px] font-semibold text-foreground transition" style={config.auraIntensity === a.key ? ACTIVE : IDLE}>{a.label}</button>)}
                </div>
              </div>
              <div>
                <SectionLabel>Aura FX</SectionLabel>
                <div className="grid grid-cols-3 gap-2 sm:grid-cols-6">
                  {AURA_FX.map((f) => <button key={f.key} aria-pressed={config.auraFx === f.key} onClick={() => update({ auraFx: f.key })} className="rounded-xl border p-2 text-[11px] font-semibold text-foreground transition" style={config.auraFx === f.key ? ACTIVE : IDLE}>{f.label}</button>)}
                </div>
              </div>
            </div>
          )}

          {tab === "Expression" && (
            <div className="mt-5 grid grid-cols-2 gap-3 sm:grid-cols-3">
              {EXPRESSIONS.map((e) => (
                <button key={e.key} aria-pressed={config.expression === e.key} onClick={() => update({ expression: e.key })} className="flex flex-col items-center gap-2 rounded-xl border p-3 transition" style={config.expression === e.key ? ACTIVE : IDLE}>
                  <div className="h-16 w-16"><AlienSpeciesAvatar species={config.species} auraColor={config.auraColor} skinVariant={config.skinVariant} eyeStyle={config.eyeStyle} expression={e.key} size="lg" /></div>
                  <span className="text-[11px] font-semibold text-foreground">{e.label}</span>
                </button>
              ))}
            </div>
          )}

          {tab === "Accessories" && (
            <div className="mt-5 space-y-6">
              {(Object.keys(ACCESSORY_CATALOG) as ("head" | "face" | "body")[]).map((slot) => (
                <div key={slot}>
                  <SectionLabel>{slot} Gear</SectionLabel>
                  <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
                    {ACCESSORY_CATALOG[slot].map((item) => {
                      const on = config.accessories.includes(item.id);
                      return (
                        <button key={item.id} aria-pressed={on} onClick={() => toggleAccessory(item.id)} className="relative flex flex-col items-center gap-1 rounded-xl border p-3 text-center transition" style={on ? ACTIVE : IDLE}>
                          {on ? <Check className="absolute right-1.5 top-1.5 h-3.5 w-3.5 text-ab-ink" /> : null}
                          <span className="text-[11px] font-semibold text-foreground">{item.name}</span>
                        </button>
                      );
                    })}
                  </div>
                </div>
              ))}
              <p className="text-[12px] text-muted-foreground">One item per slot. All gear is free to try on.</p>
            </div>
          )}

          {tab === "Backdrop" && (
            <div className="mt-5 grid grid-cols-2 gap-3 sm:grid-cols-3">
              {BACKGROUNDS.map((b) => (
                <button key={b.key} aria-pressed={config.background === b.key} onClick={() => update({ background: b.key })} className="overflow-hidden rounded-xl border transition" style={config.background === b.key ? ACTIVE : IDLE}>
                  <div className="h-20 w-full" style={{ background: b.css }} />
                  <p className="py-2 text-center text-[11px] font-semibold text-foreground">{b.label}</p>
                </button>
              ))}
            </div>
          )}

          {tab === "Markings" && (
            <div className="mt-5 grid grid-cols-2 gap-3 sm:grid-cols-3">
              {MARKINGS.map((m) => (
                <button key={m.key} aria-pressed={config.marking === m.key} onClick={() => update({ marking: m.key })} className="flex flex-col items-center gap-2 rounded-xl border p-3 transition" style={config.marking === m.key ? ACTIVE : IDLE}>
                  <div className="h-16 w-16"><AlienSpeciesAvatar species={config.species} auraColor={config.auraColor} marking={m.key} size="lg" /></div>
                  <span className="text-[11px] font-semibold text-foreground">{m.label}</span>
                </button>
              ))}
            </div>
          )}

          {tab === "Frame" && (
            <div className="mt-5 grid grid-cols-2 gap-3 sm:grid-cols-3">
              {FRAMES.map((f) => {
                const preview = frameStyleFor(f.key, config.auraColor);
                return (
                  <button key={f.key} aria-pressed={config.frame === f.key} onClick={() => update({ frame: f.key })} className="relative overflow-hidden rounded-xl border p-3 transition" style={config.frame === f.key ? ACTIVE : IDLE}>
                    <div className="relative mx-auto h-20 w-20 rounded-2xl" style={{ background: BACKGROUNDS[0].css }}>{preview ? <div className="pointer-events-none absolute inset-0 rounded-2xl" style={preview} /> : null}</div>
                    <p className="mt-2 text-center text-[11px] font-semibold text-foreground">{f.label}</p>
                  </button>
                );
              })}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
