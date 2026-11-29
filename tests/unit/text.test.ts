import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { firstUrl, hashtagOf, hashtags, segments, trimUrl, type Segment } from "@/lib/text";

const url = (text: string, href = text): Segment => ({ kind: "url", text, href });
const tag = (t: string): Segment => ({ kind: "hashtag", text: "#" + t, tag: t.toLowerCase() });
const at = (h: string): Segment => ({ kind: "mention", text: "@" + h, handle: h.toLowerCase() });
const txt = (text: string): Segment => ({ kind: "text", text });

describe("segments()", () => {
  const cases: [string, string, Segment[]][] = [
    ["plain text", "hello world", [txt("hello world")]],
    ["empty", "", []],
    ["hashtag at start", "#alien life", [tag("alien"), txt(" life")]],
    ["hashtag after space", "we are #Starseeds", [txt("we are "), tag("Starseeds")]],
    ["hashtag after punctuation", "(#ufo), #lyran!", [txt("("), tag("ufo"), txt("), "), tag("lyran"), txt("!")]],
    ["hashtag after emoji", "🔥#fire", [txt("🔥"), tag("fire")]],
    ["mid-word # is not a hashtag", "foo#bar", [txt("foo#bar")]],
    ["glued second # is not a hashtag", "#one#two", [tag("one"), txt("#two")]],
    ["digit before # is not a hashtag", "C4#x", [txt("C4#x")]],
    ["Hebrew hashtag", "שלום #שלום_עולם", [txt("שלום "), tag("שלום_עולם")]],
    ["Hebrew letter before # glues", "שלום#עולם", [txt("שלום#עולם")]],
    ["Cyrillic and Japanese hashtags", "#привет #日本語", [tag("привет"), txt(" "), tag("日本語")]],
    ["hashtag with combining marks (Devanagari)", "#हिंदी", [tag("हिंदी")]],
    ["hashtag capped at 50 characters", "#" + "a".repeat(55), [tag("a".repeat(50)), txt("aaaaa")]],
    ["lone #", "# not a tag", [txt("# not a tag")]],
    ["&# and /# are not tags (same as the database trigger)", "&#38; a/#b", [txt("&#38; a/#b")]],
    ["mention", "hi @alice_b!", [txt("hi "), at("alice_b"), txt("!")]],
    ["mention lowercased", "@Alice", [at("Alice")]],
    ["mention needs 2+ characters", "@a", [txt("@a")]],
    ["email is not a mention", "mail bob@example.com", [txt("mail bob@example.com")]],
    ["dot before @ is not a mention", "x.@alice", [txt("x.@alice")]],
    ["no mention without an ASCII handle (handles are a-z0-9_)", "תודה @דני", [txt("תודה @דני")]],
    ["url", "go https://example.com/a?b=1 now", [txt("go "), url("https://example.com/a?b=1"), txt(" now")]],
    ["http url", "http://example.com", [url("http://example.com", "http://example.com/")]],
    ["trailing period is not part of the url", "see https://x.com/a.", [txt("see "), url("https://x.com/a"), txt(".")]],
    ["trailing ?! are not part of the url", "https://x.com/a?!", [url("https://x.com/a"), txt("?!")]],
    ["trailing comma", "https://x.com, then", [url("https://x.com", "https://x.com/"), txt(", then")]],
    ["balanced parentheses stay", "https://x.com/a_(b)", [url("https://x.com/a_(b)")]],
    ["Wikipedia link then period", "https://en.wikipedia.org/wiki/Mercury_(planet).",
      [url("https://en.wikipedia.org/wiki/Mercury_(planet)"), txt(".")]],
    ["link inside parentheses", "(see https://x.com/a)", [txt("(see "), url("https://x.com/a"), txt(")")]],
    ["link in brackets", "[https://x.com/a]", [txt("["), url("https://x.com/a"), txt("]")]],
    ["url keeps its fragment (not a hashtag)", "https://x.com/p#top", [url("https://x.com/p#top")]],
    ["only a scheme is not a link", "https:// nope", [txt("https:// nope")]],
    ["javascript: is never a link", "javascript:alert(1)", [txt("javascript:alert(1)")]],
    ["quotes end a url", `"https://x.com/a"`, [txt(`"`), url("https://x.com/a"), txt(`"`)]],
    ["mixed", "#tag @bob https://a.io", [tag("tag"), txt(" "), at("bob"), txt(" "), url("https://a.io", "https://a.io/")]],
  ];
  for (const [name, input, want] of cases) it(name, () => assert.deepEqual(segments(input), want));

  it("shortens long link text but keeps the full href", () => {
    const long = "https://example.com/" + "x".repeat(80);
    const [s] = segments(long);
    assert.equal(s.kind, "url");
    assert.equal((s as Extract<Segment, { kind: "url" }>).href, long);
    assert.equal(s.text, long.slice(0, 45) + "…");
  });

  it("re-joins to the original text", () => {
    const inputs = ["foo#bar (https://x.com/a_(b)). @me, #שלום", "bob@example.com #a#b https://x.com/a?!", "🔥#fire 𝒜#x"];
    for (const s of inputs) {
      const joined = segments(s).map((x) => (x.kind === "url" && x.text.endsWith("…") ? x.href : x.text)).join("");
      assert.equal(joined, s);
    }
  });

  it("treats an astral letter before # as part of the word", () => {
    // U+1D49C MATHEMATICAL SCRIPT CAPITAL A is a letter outside the BMP (a surrogate pair in UTF-16).
    assert.deepEqual(segments("𝒜#x"), [txt("𝒜#x")]);
  });
});

describe("trimUrl()", () => {
  const cases: [string, string][] = [
    ["https://x.com/a", "https://x.com/a"],
    ["https://x.com/a.", "https://x.com/a"],
    ["https://x.com/a...", "https://x.com/a"],
    ["https://x.com/a).", "https://x.com/a"],
    ["https://x.com/a_(b)", "https://x.com/a_(b)"],
    ["https://x.com/a_(b))", "https://x.com/a_(b)"],
    ["https://x.com/a_(b)).", "https://x.com/a_(b)"],
    ["https://x.com/[1]", "https://x.com/[1]"],
    ["https://x.com/a]", "https://x.com/a"],
  ];
  for (const [input, want] of cases) it(`${input} → ${want}`, () => assert.equal(trimUrl(input), want));
});

describe("hashtagOf()", () => {
  it("accepts a single hashtag query in any script", () => {
    assert.equal(hashtagOf("#Alien"), "alien");
    assert.equal(hashtagOf("  #שלום "), "שלום");
    assert.equal(hashtagOf("#日本語"), "日本語");
  });
  it("rejects anything else", () => {
    for (const q of ["alien", "#", "#a b", "##a", "#" + "a".repeat(51), "#a!"]) assert.equal(hashtagOf(q), null, q);
  });
});

describe("firstUrl() / hashtags()", () => {
  it("firstUrl returns the normalised href of the first link", () => {
    assert.equal(firstUrl("a https://Example.com/x. b https://two.io"), "https://example.com/x");
    assert.equal(firstUrl("no links here #tag"), null);
  });
  it("hashtags lists lowercase tags in order, skipping glued ones", () => {
    assert.deepEqual(hashtags("#One foo#two #שלום (#Three)"), ["one", "שלום", "three"]);
    assert.deepEqual(hashtags("nothing"), []);
  });
});
