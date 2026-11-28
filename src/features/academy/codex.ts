import { cleanText } from "./content";
import type { Course } from "./useAcademy";

/** The design's "Codex" export: the whole course as a plain-text file, built in the browser. */
export function downloadCodex(c: Course) {
  const rule = "─".repeat(48);
  const txt = [
    c.title.toUpperCase(),
    "ALIENBOOK · COURSE CODEX",
    c.holder_handle ? `Guided by @${c.holder_handle}` : "",
    "",
    c.teaser ?? "",
    "",
    ...c.lessons.flatMap((l, i) => [rule, `LESSON ${i + 1} OF ${c.lessons.length}`, l.title, "", cleanText(l.body), ""]),
    rule,
    `${typeof location !== "undefined" ? location.origin : ""}/channels/${c.id}`,
  ].join("\n");
  const url = URL.createObjectURL(new Blob([txt], { type: "text/plain;charset=utf-8" }));
  const a = document.createElement("a");
  a.href = url;
  a.download = `${c.title.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "") || "course"}-codex.txt`;
  document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
