import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { FALLBACK, cardRows, membershipLine, money, perMonth, perkRows, span, yearlySaving, type Membership } from "@/features/membership/plans";
import { NAV_V2, isLaunched } from "@/components/shell/nav";

test("the page's fallback plans match the database's", () => {
  const sql = readFileSync(new URL("../../supabase/migrations/20261230130000_membership_plans.sql", import.meta.url), "utf8");
  for (const p of FALLBACK.plans) {
    const row = sql.match(new RegExp(`\\('${p.tier}',\\s*\\d, '${p.name}',\\s*'([^']+)',\\s*(true|false),\\s*(.+?)\\)[,\\n]`));
    assert.ok(row, p.tier);
    assert.equal(row[1], p.tagline); assert.equal(row[2], String(p.popular));
    const k = p.perks;
    assert.deepEqual(row[3].split(",").map((x) => x.trim()).slice(0, 9), [p.month_cents, p.year_cents, `'${p.mark}'`, k.post_chars, k.edit_hours, k.scheduled_posts, k.portraits_per_day, k.credits_per_month, k.reach_pct].map(String), p.tier);
  }
});

test("prices, saving and times read well", () => {
  const [plus, , authority] = FALLBACK.plans;
  assert.equal(money(499, "usd"), "$4.99"); assert.equal(money(3900, "usd"), "$39");
  assert.equal(perMonth(plus, "year"), 399); assert.equal(perMonth(plus, "month"), 499);
  assert.equal(yearlySaving(plus), 20); assert.equal(yearlySaving(authority), 17);
  assert.equal(span(24), "24 hours"); assert.equal(span(72), "3 days"); assert.equal(span(30), "30 hours");
});

test("a card lists only what the plan adds, and never a quota for a closed feature", () => {
  const plus = cardRows(perkRows(false), FALLBACK.plans[0], FALLBACK.free).map((r) => r.key);
  assert.ok(plus.includes("mark") && plus.includes("ali_per_day"));
  assert.ok(!plus.includes("priority_support"), "Plus has standard support");
  assert.ok(!plus.includes("credits_per_month") && !plus.includes("portraits_per_day"));
  assert.ok(perkRows(true).some((r) => r.key === "credits_per_month"));
});

test("the member's own line", () => {
  const m: Membership = { tier: "plus", status: "active", current_period_end: "2027-01-30T12:00:00Z", cancel_at: null, interval: "month", managed: true, post_chars: 4000, edit_hours: 72 };
  assert.equal(membershipLine(m), "Renews on January 30, 2027.");
  assert.match(membershipLine({ ...m, cancel_at: "2027-01-30T12:00:00Z" }), /keep everything until January 30, 2027/);
  assert.match(membershipLine({ ...m, status: "past_due" }), /Update your card/);
  assert.match(membershipLine({ ...m, managed: false }), /^Active until/);
});

test("the membership page is open and in the menu", () => {
  assert.ok(isLaunched("/membership"));
  assert.ok(NAV_V2.some((n) => n.to === "/membership" && !n.offRail && !n.member));
});
