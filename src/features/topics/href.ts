/** The page a brief lives on, from its ref (wire:<id>, archive:<id>, timeline:<slug>, lesson:<channel>:<n>). */
export function briefHref(ref: string): string {
  const [kind, a, b] = ref.split(":");
  if (kind === "wire") return `/wire/${a}`;
  if (kind === "archive") return `/atlas/archive/${a}`;
  if (kind === "timeline") return `/atlas/timeline/${ref.slice("timeline:".length)}`;
  if (kind === "lesson") return `/channels/${a}/db-${b}`;
  return "/wire";
}
