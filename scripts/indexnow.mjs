// Tells Bing and the other IndexNow search engines about the newsroom's newest stories, so they are found within hours.
// Google does not take part in IndexNow; it reads /news-sitemap.xml. Only public addresses are sent. The key is public
// by design: it proves that whoever sends also controls the site (public/<key>.txt).
//   node scripts/indexnow.mjs [hours=7]        DRY=1 only prints what would be sent
const SITE = "https://alienbook.io", KEY = "ebdcd103ca11126b2edd5cfdf8c5c3f0";
const hours = Number(process.argv[2] ?? 7);
const res = await fetch(`${SITE}/news-sitemap.xml`);
if (!res.ok) throw new Error(`news sitemap: ${res.status}`);
const since = Date.now() - hours * 3_600_000;
const urlList = [...(await res.text()).matchAll(/<loc>([^<]+)<\/loc>.*?<news:publication_date>([^<]+)</g)].filter((m) => Date.parse(m[2]) >= since).map((m) => m[1]);
console.log(`${urlList.length} new stories in the last ${hours} hours`);
if (urlList.length && !process.env.DRY) {
  const r = await fetch("https://api.indexnow.org/indexnow", { method: "POST", headers: { "Content-Type": "application/json; charset=utf-8" }, body: JSON.stringify({ host: new URL(SITE).host, key: KEY, keyLocation: `${SITE}/${KEY}.txt`, urlList }) });
  console.log("IndexNow answered", r.status);
  if (r.status !== 200 && r.status !== 202) process.exit(1);
}
