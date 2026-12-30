// The membership plans as the page shows them. The database is the source (membership_catalog(), migration
// 20261230130000): prices and quotas there are the ones that are charged and enforced. FALLBACK mirrors them for the
// first paint and for the moment the server cannot be reached; nothing can be bought from it.
export type Tier = "plus" | "premium" | "authority";
export type Mark = "blue" | "gold";
export type Interval = "month" | "year";
export type Perks = {
  ali_per_day: number; ali_images_per_day: number; post_chars: number; edit_hours: number; scheduled_posts: number;
  portraits_per_day: number; credits_per_month: number; reach_pct: number; priority_support: boolean;
};
export type Plan = { tier: Tier; name: string; tagline: string; popular: boolean; currency: string; month_cents: number; year_cents: number; mark: Mark; perks: Perks };
export type Catalog = { on_sale: boolean; test: boolean; free: Perks; plans: Plan[] };
export type Membership = {
  tier: Tier | null; status: string | null; current_period_end: string | null; cancel_at: string | null; interval: Interval | null;
  /** Paid through Stripe (so there is a card, invoices and something to cancel). */
  managed: boolean; post_chars: number; edit_hours: number;
};

const perks = (a: number, i: number, c: number, e: number, s: number, p: number, cr: number, r: number, support: boolean): Perks =>
  ({ ali_per_day: a, ali_images_per_day: i, post_chars: c, edit_hours: e, scheduled_posts: s, portraits_per_day: p, credits_per_month: cr, reach_pct: r, priority_support: support });
export const FALLBACK: Catalog = {
  on_sale: false, test: false, free: perks(2, 1, 2200, 24, 50, 3, 0, 0, false),
  plans: [
    { tier: "plus", name: "Plus", tagline: "Get verified and go further", popular: false, currency: "usd", month_cents: 499, year_cents: 4788, mark: "blue", perks: perks(25, 3, 4000, 72, 100, 10, 500, 10, false) },
    { tier: "premium", name: "Premium", tagline: "Ali at full power", popular: true, currency: "usd", month_cents: 1199, year_cents: 11388, mark: "blue", perks: perks(75, 10, 10000, 168, 250, 20, 1500, 25, true) },
    { tier: "authority", name: "Authority", tagline: "For creators and businesses", popular: false, currency: "usd", month_cents: 3900, year_cents: 38400, mark: "gold", perks: perks(200, 25, 25000, 720, 1000, 50, 5000, 40, true) },
  ],
};

export const money = (cents: number, currency: string) =>
  new Intl.NumberFormat("en-US", { style: "currency", currency: currency.toUpperCase(), minimumFractionDigits: cents % 100 ? 2 : 0 }).format(cents / 100);
export const perMonth = (p: Plan, i: Interval) => (i === "year" ? Math.round(p.year_cents / 12) : p.month_cents);
/** Whole percent saved by paying yearly, rounded down so it never promises more than it gives. */
export const yearlySaving = (p: Plan) => Math.max(0, Math.floor((1 - p.year_cents / (p.month_cents * 12)) * 100));
const n = (x: number) => x.toLocaleString("en-US");
export const span = (hours: number) => (hours % 24 || hours < 48 ? `${hours} hours` : `${hours / 24} days`);

export type PerkKey = "mark" | keyof Perks;
export type PerkRow = { key: PerkKey; label: string; say: (p: Perks, mark: Mark | null) => string; cell: (p: Perks, mark: Mark | null) => string };
const ROWS: PerkRow[] = [
  { key: "mark", label: "Verified check", say: (_, m) => (m === "gold" ? "Gold check on your name, everywhere" : "Blue check on your name, everywhere"), cell: (_, m) => (m ? (m === "gold" ? "Gold" : "Blue") : "None") },
  { key: "ali_per_day", label: "Requests to Ali, a day", say: (p) => `${n(p.ali_per_day)} requests to Ali a day, up to ${n(p.ali_images_per_day)} of them pictures`, cell: (p) => n(p.ali_per_day) },
  { key: "ali_images_per_day", label: "Pictures by Ali, a day", say: () => "", cell: (p) => n(p.ali_images_per_day) },
  { key: "reach_pct", label: "Reach in For You", say: (p) => `${p.reach_pct}% more weight in For You`, cell: (p) => (p.reach_pct ? `+${p.reach_pct}%` : "Standard") },
  { key: "post_chars", label: "Characters in a post", say: (p) => `Posts up to ${n(p.post_chars)} characters`, cell: (p) => n(p.post_chars) },
  { key: "edit_hours", label: "Time to edit a post", say: (p) => `Edit a post for ${span(p.edit_hours)}`, cell: (p) => span(p.edit_hours) },
  { key: "scheduled_posts", label: "Scheduled posts", say: (p) => `${n(p.scheduled_posts)} posts waiting in your schedule`, cell: (p) => n(p.scheduled_posts) },
  { key: "credits_per_month", label: "Photo credits, a month", say: (p) => `${n(p.credits_per_month)} photo credits a month`, cell: (p) => (p.credits_per_month ? n(p.credits_per_month) : "Earned") },
  { key: "portraits_per_day", label: "Lineage photos, a day", say: (p) => `${n(p.portraits_per_day)} lineage photos a day`, cell: (p) => n(p.portraits_per_day) },
  { key: "priority_support", label: "Support", say: () => "Support answers you first", cell: (p) => (p.priority_support ? "First" : "Standard") },
];
/** Only what a member can really use today: photo quotas appear once the photo studio is open. */
export const perkRows = (studioOpen: boolean): PerkRow[] => ROWS.filter((r) => studioOpen || (r.key !== "credits_per_month" && r.key !== "portraits_per_day"));
/** The lines on a plan's card: where it gives more than the free account (pictures are part of the Ali line). */
export const cardRows = (rows: PerkRow[], plan: Plan, free: Perks) => rows.filter((r) => r.key !== "ali_images_per_day" && (r.key === "mark" || plan.perks[r.key] !== free[r.key]));

export const dateLabel = (iso: string) => new Date(iso).toLocaleDateString("en-US", { month: "long", day: "numeric", year: "numeric" });
/** One line about the member's own plan. */
export function membershipLine(m: Membership): string {
  if (m.status === "past_due") return "Your last payment didn't go through. Update your card to keep your plan.";
  if (m.cancel_at) return `Cancelled. You keep everything until ${dateLabel(m.cancel_at)}.`;
  if (m.managed && m.current_period_end) return `Renews on ${dateLabel(m.current_period_end)}.`;
  return m.current_period_end ? `Active until ${dateLabel(m.current_period_end)}.` : "Active.";
}
