import type { Metadata } from "next";
import Link from "next/link";
import { TRACKER, TRACKER_REVIEWED, countries } from "@/features/atlas/tracker";
import { TrackerView } from "@/features/atlas/TrackerView";
import { ShareButton } from "@/features/share/ShareButton";
import { siteUrl } from "@/lib/site";

const n = TRACKER.length;
const nations = countries().filter((c) => c.name !== "United Nations").length;
const active = TRACKER.filter((r) => r.status === "active").length;

export const metadata: Metadata = {
  title: "Disclosure Tracker: every government UFO program, worldwide",
  description: `${n} government programs, agencies, inquiries, hearings, laws and releases on UFOs and UAP in ${nations} countries and at the UN, from Project Sign in 1947 to PURSUE, each with its source.`,
  alternates: { canonical: "/atlas/tracker" },
};

export default function Tracker() {
  const reviewed = new Date(TRACKER_REVIEWED).toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric", timeZone: "UTC" });
  return (
    <main className="min-h-screen border-ab-line md:border-x">
      <header className="border-b border-ab-line px-4 pb-5 pt-6">
        <p className="text-[13px] text-ab-muted"><Link href="/atlas" className="hover:text-ab-text hover:underline">The Record</Link> · Disclosure Tracker</p>
        <h1 className="mt-1.5 text-[30px] font-extrabold leading-[34px] tracking-[-0.03em] text-ab-text">Every government UFO program, worldwide</h1>
        <p className="mt-2 max-w-[560px] text-[15px] leading-[22px] text-ab-text2">Programs, agencies, inquiries, hearings, laws and releases on UFOs and UAP, from Project Sign in 1947 to today. Each one links the page it rests on.</p>
        <dl className="mt-4 flex gap-6">
          {[[n, "entries"], [nations, "countries + the UN"], [active, "active now"]].map(([v, l]) => (
            <div key={String(l)}><dt className="sr-only">{l}</dt><dd><span className="block text-[22px] font-extrabold leading-6 text-ab-text">{v}</span><span className="text-[13px] text-ab-muted">{l}</span></dd></div>
          ))}
        </dl>
        <div className="mt-4 flex flex-wrap items-center gap-3">
          <ShareButton url={`${siteUrl()}/atlas/tracker`} text={`Every government UFO program, worldwide: ${n} entries in ${nations} countries, each with its source.`} />
          <span className="text-[12px] text-ab-muted">Checked {reviewed}. Something missing? <Link href="/support" className="font-semibold text-ab-text hover:underline">Tell us</Link></span>
        </div>
      </header>
      <TrackerView />
    </main>
  );
}
