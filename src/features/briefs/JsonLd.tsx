/** Structured data block. The JSON is pre-escaped by its builder; type ld+json is never executed. */
export function JsonLd({ json }: { json: string }) {
  return <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: json }} />;
}
