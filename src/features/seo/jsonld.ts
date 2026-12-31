// Structured data search engines read. Pure builders; "<" is escaped so text can never close the script tag.
export const ldJson = (o: unknown) => JSON.stringify(o).replace(/</g, "\\u003c");

export const publisher = (base: string) => ({ "@type": "Organization", name: "Alienbook", url: base, logo: { "@type": "ImageObject", url: `${base}/icons/icon-512.png` } });

/** The path to a page, shown by search engines in place of a bare address. */
export function breadcrumbs(base: string, trail: [name: string, path: string][]) {
  return { "@context": "https://schema.org", "@type": "BreadcrumbList", itemListElement: trail.map(([name, path], i) => ({ "@type": "ListItem", position: i + 1, name, item: `${base}${path}` })) };
}
