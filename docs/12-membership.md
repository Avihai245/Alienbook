# Membership and Stripe

Three paid plans (Plus, Premium, Authority) on `/membership`. Prices and every limit live in one table, `private.membership_plans`; the page, the database checks and Stripe all read from it.

## How it fits together
| Part | Where |
|---|---|
| Who is a member | `public.memberships` + `private.member_tier(uid)` (from `20261230120000`) |
| Plans, limits, check, reach | `20261230130000_membership_plans.sql` |
| Checkout, billing portal, webhook | Edge Function `membership` |
| Page | `src/features/membership/` |
| Check next to a name | `src/components/ui/VerifiedBadge.tsx` |

Only the signed Stripe webhook can make someone a member. The browser never sends a price, a plan limit or a user id. The check means "paying member", not "identity confirmed", and says so when tapped.

## Sales switch
`app_settings['membership.sales']`:
- `off` (default): the page shows the plans and a waitlist.
- `test`: only admins can buy, with a Stripe test key.
- `open`: everyone can buy. The function refuses this with a test key. People on the waitlist are told once.

## Going live (owner)
1. Apply the migrations `20261230120000` and then `20261230130000`.
2. Deploy the function with JWT verification **off** (Stripe calls it without a user token; the function checks people itself): `supabase functions deploy membership --no-verify-jwt`.
3. In Stripe, add a webhook to `https://<project>.supabase.co/functions/v1/membership` with the events `checkout.session.completed`, `customer.subscription.created`, `customer.subscription.updated`, `customer.subscription.deleted`, `invoice.paid` and `invoice.payment_failed`.
4. Supabase → Edge Functions → Secrets: `STRIPE_SECRET_KEY`, `STRIPE_WEBHOOK_SECRET`. Never in Git, Amplify or the browser.
5. Set `membership.sales` to `test`, buy a plan with an admin account and a Stripe test card, cancel it from the portal.
6. Swap both secrets for the live ones, then set `membership.sales` to `open`.

Products, prices and the billing portal settings are created in Stripe on first use.

## Test locally
`node scripts/qa/membership-flow.mjs` runs the flow against a local Supabase and `stripe-mock`. SQL tests: `supabase/tests/membership.test.sql`.

## Undo
Set `membership.sales` to `off` to stop new sales; existing members keep their plan. Full removal: cancel the Stripe subscriptions first, then `supabase/rollback/20261230130000_membership_plans.down.sql`.
