import Link from "next/link";
import { Fragment, type ReactNode } from "react";
import { AlertTriangle } from "lucide-react";
import { LEGAL_DOCS, type Block, type LegalDoc } from "./docs";

/** Renders `[label](/path)` as internal links; everything else as plain text. */
function rich(text: string): ReactNode {
  const out: ReactNode[] = [];
  const re = /\[([^\]]+)\]\((\/[^)\s]*)\)/g;
  let last = 0, i = 0;
  for (const m of text.matchAll(re)) {
    const at = m.index ?? 0;
    if (at > last) out.push(<Fragment key={i++}>{text.slice(last, at)}</Fragment>);
    out.push(<Link key={i++} href={m[2]} className="font-semibold text-ab-ink underline-offset-2 hover:underline">{m[1]}</Link>);
    last = at + m[0].length;
  }
  if (last < text.length) out.push(<Fragment key={i++}>{text.slice(last)}</Fragment>);
  return out;
}

function BlockView({ b }: { b: Block }) {
  if ("p" in b) return <p className="mt-3 text-[15px] leading-[23px] text-ab-text2">{rich(b.p)}</p>;
  if ("note" in b) return <p className="mt-3 rounded-xl border border-ab-line bg-ab-surf px-4 py-3 text-[14px] leading-[21px] text-ab-text">{rich(b.note)}</p>;
  if ("ul" in b) return <ul className="mt-3 list-disc space-y-2 pl-5 text-[15px] leading-[23px] text-ab-text2 marker:text-ab-muted">{b.ul.map((x, i) => <li key={i}>{rich(x)}</li>)}</ul>;
  return (
    <div className="mt-3 overflow-x-auto rounded-xl border border-ab-line">
      <table className="w-full min-w-[520px] border-collapse text-left text-[14px] leading-5">
        <thead className="bg-ab-surf"><tr>{b.table.head.map((h) => <th key={h} scope="col" className="border-b border-ab-line px-3 py-2 font-bold text-ab-text">{h}</th>)}</tr></thead>
        <tbody>{b.table.rows.map((r, i) => <tr key={i} className="border-b border-ab-line last:border-0">{r.map((c, j) => <td key={j} className={`px-3 py-2 align-top ${j === 0 ? "font-semibold text-ab-text" : "text-ab-text2"}`}>{rich(c)}</td>)}</tr>)}</tbody>
      </table>
    </div>
  );
}

export function DraftBanner() {
  return (
    <div role="note" className="flex items-start gap-2.5 border-b border-[#e8c547]/40 bg-[#e8c547]/10 px-4 py-3 text-[14px] leading-5 text-ab-text">
      <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-[#c79a00]" aria-hidden />
      <p><b>Draft — requires legal review before publication.</b> Bracketed values such as [Operator legal name] are placeholders.</p>
    </div>
  );
}

export function LegalPage({ doc }: { doc: LegalDoc }) {
  return (
    <main className="min-h-screen border-ab-line md:border-x">
      <div className="sticky top-[53px] z-20 flex min-h-[53px] items-center border-b border-ab-line bg-ab-bg/80 px-4 py-2 backdrop-blur-xl md:top-0">
        <div className="min-w-0"><p className="truncate text-[20px] font-bold leading-6 text-ab-text">{doc.short}</p><p className="truncate text-[13px] leading-4 text-ab-muted">Alienbook policies</p></div>
      </div>
      <DraftBanner />
      <article className="mx-auto max-w-[760px] px-4 pb-16 pt-6 sm:px-6">
        <h1 className="text-[30px] font-extrabold leading-[1.1] tracking-[-0.02em] text-ab-text sm:text-[36px]">{doc.title}</h1>
        <p className="mt-2 text-[13px] text-ab-muted">Last updated <time dateTime={doc.updated}>{new Date(doc.updated + "T00:00:00Z").toLocaleDateString("en-US", { month: "long", day: "numeric", year: "numeric", timeZone: "UTC" })}</time> · Draft</p>
        <p className="mt-5 text-[16px] leading-[25px] text-ab-text">{rich(doc.intro)}</p>
        {doc.sections.length > 3 ? (
          <nav aria-label="On this page" className="mt-6 rounded-2xl border border-ab-line p-4">
            <p className="text-[13px] font-bold uppercase tracking-[0.14em] text-ab-ink">On this page</p>
            <ol className="mt-2 grid gap-1 sm:grid-cols-2">{doc.sections.map((s) => <li key={s.id}><a href={`#${s.id}`} className="text-[14px] text-ab-text hover:text-ab-ink hover:underline">{s.h}</a></li>)}</ol>
          </nav>
        ) : null}
        {doc.sections.map((s) => (
          <section key={s.id} id={s.id} className="scroll-mt-[120px] pt-8 md:scroll-mt-[70px]">
            <h2 className="text-[20px] font-extrabold leading-7 text-ab-text">{s.h}</h2>
            {s.blocks.map((b, i) => <BlockView key={i} b={b} />)}
          </section>
        ))}
        <nav aria-label="Other policies" className="mt-12 border-t border-ab-line pt-6">
          <p className="text-[13px] font-bold uppercase tracking-[0.14em] text-ab-muted">Other policies</p>
          <ul className="mt-3 flex flex-wrap gap-2">
            {LEGAL_DOCS.filter((d) => d.slug !== doc.slug).map((d) => (
              <li key={d.slug}><Link href={`/legal/${d.slug}`} className="inline-flex h-9 items-center rounded-full border border-ab-line px-3.5 text-[14px] font-semibold text-ab-text transition-colors hover:border-ab-accent">{d.short}</Link></li>
            ))}
          </ul>
        </nav>
      </article>
    </main>
  );
}
