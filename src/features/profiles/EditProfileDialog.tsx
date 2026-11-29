"use client";
import { useRef, useState } from "react";
import { Camera, X, Plus } from "lucide-react";
import { Modal } from "@/components/ui/Modal";
import { BeingAvatar } from "@/components/ui/BeingAvatar";
import { useAuth } from "@/features/auth/AuthProvider";
import { SPECIES } from "@/features/species/species";
import { DB_SPECIES } from "@/features/species/tribes";
import { AURA_COLORS_LIST } from "@/features/species/species";
import { updateMyProfile, uploadMedia } from "@/lib/api";
import { toast } from "@/components/ui/toast";
import type { AppError } from "@/lib/errors";
import type { Profile } from "@/lib/types";

const field = "w-full rounded-md border border-ab-line2 bg-transparent px-3 pb-2 pt-6 text-[17px] text-ab-text focus:border-ab-accent focus:outline-none";

function Labeled({ label, count, max, children }: { label: string; count?: number; max?: number; children: React.ReactNode }) {
  return (
    <label className="relative block">
      <span className="pointer-events-none absolute left-3 top-1.5 text-[13px] text-ab-muted">{label}</span>
      {max != null ? <span className="pointer-events-none absolute right-3 top-1.5 text-[13px] text-ab-muted">{count}/{max}</span> : null}
      {children}
    </label>
  );
}

export function EditProfileDialog({ profile, onClose, onSaved }: { profile: Profile; onClose: () => void; onSaved: (handle: string) => void }) {
  const { user } = useAuth();
  const [name, setName] = useState(profile.display_name);
  const [handle, setHandle] = useState(profile.handle);
  const [bio, setBio] = useState(profile.bio ?? "");
  const [location, setLocation] = useState(profile.location ?? "");
  const [link, setLink] = useState(profile.profile_link ?? "");
  const [mission, setMission] = useState(profile.mission ?? "");
  const [species, setSpecies] = useState(profile.species ?? "human");
  const [aura, setAura] = useState(profile.aura_color ?? "#20F6D3");
  const [links, setLinks] = useState(profile.links ?? []);
  const [avatar, setAvatar] = useState(profile.avatar_url);
  const [banner, setBanner] = useState(profile.banner_url);
  const [busy, setBusy] = useState<string | null>(null);
  const avRef = useRef<HTMLInputElement>(null);
  const bnRef = useRef<HTMLInputElement>(null);

  const upload = async (f: File | undefined, kind: "avatar" | "banner") => {
    if (!f || !user) return;
    if (!f.type.startsWith("image/")) { toast.error("Choose an image file"); return; }
    setBusy(kind);
    try { const url = await uploadMedia(user.id, f, "profile-images"); if (kind === "avatar") setAvatar(url); else setBanner(url); }
    catch (e) { toast.error("Upload failed", (e as AppError).message); }
    finally { setBusy(null); }
  };

  const save = async () => {
    setBusy("save");
    try {
      const cleanLinks = links.filter((l) => l.label.trim() && l.url.trim()).map((l) => ({ label: l.label.trim().slice(0, 40), url: /^https?:\/\//.test(l.url.trim()) ? l.url.trim() : "https://" + l.url.trim() }));
      const cleanLink = link.trim() ? (/^https?:\/\//.test(link.trim()) ? link.trim() : "https://" + link.trim()) : null;
      await updateMyProfile(profile.id, {
        display_name: name.trim(), handle: handle.trim().toLowerCase(), bio: bio.trim() || null, location: location.trim() || null,
        profile_link: cleanLink, mission: mission.trim() || null, species, aura_color: aura, links: cleanLinks, avatar_url: avatar, banner_url: banner,
      });
      toast("Profile saved");
      onSaved(handle.trim().toLowerCase());
      onClose();
    } catch (e) { toast.error("Couldn't save", (e as AppError).message); }
    finally { setBusy(null); }
  };

  return (
    <Modal open onClose={onClose} title="Edit profile" footer={
      <button onClick={save} disabled={!!busy || !name.trim()} className="h-9 w-full rounded-full bg-ab-text text-[15px] font-bold text-ab-bg disabled:opacity-50">{busy === "save" ? "Saving…" : "Save"}</button>
    }>
      <div className="relative h-[180px] w-full bg-ab-surf2" style={banner ? { backgroundImage: `url("${encodeURI(banner)}")`, backgroundSize: "cover", backgroundPosition: "center" } : undefined}>
        <div className="absolute inset-0 flex items-center justify-center gap-3 bg-black/30">
          <button onClick={() => bnRef.current?.click()} aria-label="Change cover" className="flex h-11 w-11 items-center justify-center rounded-full bg-black/60 text-white">{busy === "banner" ? "…" : <Camera className="h-5 w-5" />}</button>
          {banner ? <button onClick={() => setBanner(null)} aria-label="Remove cover" className="flex h-11 w-11 items-center justify-center rounded-full bg-black/60 text-white"><X className="h-5 w-5" /></button> : null}
        </div>
        <input ref={bnRef} type="file" accept="image/jpeg,image/png,image/webp" hidden onChange={(e) => upload(e.target.files?.[0], "banner")} />
      </div>
      <div className="px-4">
        <div className="relative -mt-12 h-24 w-24 overflow-hidden rounded-full border-4 border-ab-bg bg-ab-surf2">
          <BeingAvatar being={{ ...profile, avatar_url: avatar, species, aura_color: aura }} size="lg" />
          <button onClick={() => avRef.current?.click()} aria-label="Change profile picture" className="absolute inset-0 flex items-center justify-center bg-black/40 text-white">{busy === "avatar" ? "…" : <Camera className="h-5 w-5" />}</button>
          <input ref={avRef} type="file" accept="image/jpeg,image/png,image/webp,image/gif" hidden onChange={(e) => upload(e.target.files?.[0], "avatar")} />
        </div>
        {avatar ? <button onClick={() => setAvatar(null)} className="mt-1 text-[13px] text-ab-ink">Use my species avatar instead</button> : null}
        <div className="mt-4 space-y-4 pb-4">
          <Labeled label="Name" count={name.length} max={50}><input value={name} maxLength={50} onChange={(e) => setName(e.target.value)} className={field} /></Labeled>
          <Labeled label="Username"><input value={handle} maxLength={20} onChange={(e) => setHandle(e.target.value.replace(/[^a-zA-Z0-9_]/g, ""))} className={field} /></Labeled>
          <Labeled label="Bio" count={bio.length} max={280}><textarea value={bio} maxLength={280} rows={3} onChange={(e) => setBio(e.target.value)} className={`${field} resize-none`} /></Labeled>
          <Labeled label="Mission" count={mission.length} max={120}><input value={mission} maxLength={120} onChange={(e) => setMission(e.target.value)} className={field} /></Labeled>
          <Labeled label="Location" count={location.length} max={40}><input value={location} maxLength={40} onChange={(e) => setLocation(e.target.value)} className={field} /></Labeled>
          <Labeled label="Website"><input value={link} onChange={(e) => setLink(e.target.value)} placeholder="https://" className={field} /></Labeled>
          <div>
            <p className="mb-2 text-[13px] font-semibold text-ab-muted">Links (up to 5)</p>
            {links.map((l, i) => (
              <div key={i} className="mb-2 flex gap-2">
                <input value={l.label} maxLength={40} placeholder="Label" aria-label={`Link ${i + 1} label`} onChange={(e) => setLinks(links.map((x, j) => (j === i ? { ...x, label: e.target.value } : x)))} className="h-11 w-1/3 rounded-md border border-ab-line2 bg-transparent px-3 text-[15px] text-ab-text focus:border-ab-accent focus:outline-none" />
                <input value={l.url} placeholder="https://" aria-label={`Link ${i + 1} URL`} inputMode="url" onChange={(e) => setLinks(links.map((x, j) => (j === i ? { ...x, url: e.target.value } : x)))} className="h-11 flex-1 rounded-md border border-ab-line2 bg-transparent px-3 text-[15px] text-ab-text focus:border-ab-accent focus:outline-none" />
                <button onClick={() => setLinks(links.filter((_, j) => j !== i))} aria-label={`Remove link ${i + 1}`} className="flex h-11 w-11 items-center justify-center rounded-full text-ab-muted hover:bg-ab-text/[0.08]"><X className="h-4 w-4" /></button>
              </div>
            ))}
            {links.length < 5 ? <button onClick={() => setLinks([...links, { label: "", url: "" }])} className="flex items-center gap-1 text-[14px] font-semibold text-ab-ink"><Plus className="h-4 w-4" />Add link</button> : null}
          </div>
          <div>
            <p className="mb-2 text-[13px] font-semibold text-ab-muted">Species</p>
            <div className="flex flex-wrap gap-2">
              {DB_SPECIES.map((s) => (
                <button key={s} onClick={() => setSpecies(s)} aria-pressed={species === s} className={`rounded-full border px-3 py-1.5 text-[14px] font-semibold ${species === s ? "border-ab-accent bg-ab-accent/15 text-ab-text" : "border-ab-line2 text-ab-muted"}`}>{SPECIES[s].emoji} {SPECIES[s].name}</button>
              ))}
            </div>
          </div>
          <div>
            <p className="mb-2 text-[13px] font-semibold text-ab-muted">Aura</p>
            <div className="flex flex-wrap gap-2">
              {[...AURA_COLORS_LIST, { hex: "#20F6D3", name: "Teal (default)" }].map((c) => (
                <button key={c.hex} onClick={() => setAura(c.hex)} aria-label={c.name} aria-pressed={aura.toLowerCase() === c.hex.toLowerCase()} className={`h-9 w-9 rounded-full border-2 ${aura.toLowerCase() === c.hex.toLowerCase() ? "border-ab-text" : "border-transparent"}`} style={{ background: c.hex }} />
              ))}
            </div>
          </div>
        </div>
      </div>
    </Modal>
  );
}
