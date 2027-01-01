# Every World: shop, wallet and credits

Everything starts switched off. The shop sells looks only: suits, hats, back pieces, light, cars and finishes.

| Part | Where |
|---|---|
| Items, packs, wallets, orders | `20270101220000_world_shop.sql` |
| Names, texts, rules in the browser | `src/features/worlds/shop.ts` (a test compares it with the table) |
| Shop and wallet | `src/features/worlds/Shop.tsx`, drawn by `engine/studio.ts` |
| Suits and things on the body | `src/features/worlds/engine/style.ts` |
| Checkout, webhook, refunds | Edge Function `membership`, action `credits` |

## Two kinds of credits
- Earned: `private.world_lives.credits`. They also buy ships and upgrades.
- Bought: `private.world_wallets.bought`. Only the server changes them. They pay for the shop and for homes, never for ships or upgrades.

A price is taken from earned credits first.

## Switches (`app_settings`)
- `world.shop`: `off`, `test` (admins) or `open`. Open it alone to let people spend earned credits.
- `world.credit_sales`: `off`, `test` (admins, Stripe test key) or `open` (needs a live key).
- `world.month_cap_cents`: the most one person can spend in 30 days (20000).

Prices: `private.world_items`, `private.world_packs`. Monthly credits for members: `private.world_member_packs`.

## Going live
1. Set up Stripe as in `12-membership.md`, and deploy the function `membership` again.
2. Add these events to the same webhook: `checkout.session.completed`, `checkout.session.async_payment_succeeded`, `charge.refunded`, `charge.dispute.created`.
3. Set both switches to `test`, buy a pack with an admin account and a test card, refund it in Stripe, and see the credits go.
4. Swap the Stripe secrets for the live ones, then set the switches to `open`.

Refunds are made in Stripe. The webhook takes back the credits that are still there. A dispute that you win does not bring them back by itself.

New pictures after a change of an item: `node scripts/worlds/shop.cjs` with the dev server running.
