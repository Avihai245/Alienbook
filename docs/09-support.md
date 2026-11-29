# 09 — Support desk

Migration `supabase/migrations/20261130000300_support.sql` (rollback `supabase/rollback/20261130000300_support.down.sql`, keeps the tables and rows). Tests: `supabase/tests/support.test.sql` (16 assertions), `e2e/support.spec.ts` (three beings, browser).

## What it is
- **Beings and advertisers** open a request at `/support`, follow it at `/support/tickets` and `/support/tickets/<id>`: reply, close, reopen within `support.reopen_days` (14), rate 1–5 with an optional comment.
- **Staff** work the queue at `/admin/support` and a request at `/admin/support/<id>`: filters (status, topic, assignee, priority, waiting over the target), search (subject, `#number`, `@handle`), assign, reply, internal note, status / priority / topic, canned replies, requester card, related items, timeline.
- **Updates are in-app only.** A staff reply or a resolve/close/reopen writes a `system` notification (`entity_type = 'support_ticket'`, payload `{event, text, href: '/support/tickets/<id>', ticket_id, ticket_number}`). No email is sent — there is no mail provider; the UI says so on both sides.

Deep links prefill the contact form: `/support?topic=<account|safety|report|content|post|ads|billing|business|bug|other>` plus optional `&business=<uuid>`, `&campaign=<uuid>`, `&post=<transmission uuid>`, `&report=<uuid>`, `&from=<path on this site>`. The database validates every context value (see below); the form lets the being remove any of them.

## Data
| Table | Purpose |
|---|---|
| `support_tickets` | One request: requester, category (`account`, `safety`, `content`, `billing_ads`, `bug`, `other`), subject, status, priority 1–4 (safety starts at 2, the rest at 3), assignee, `context` jsonb (`business_id`, `campaign_id`, `transmission_id`, `report_id`, `page`), `business_id`, `waiting_since`, `first_response_at`, `resolved_at`, `closed_at`/`closed_by`, `reopened_count`, `satisfaction` (+ comment, `rated_at`), `requester_seen_at`. Deleted with the requester's account. |
| `support_messages` | Thread rows: `kind` `message` / `note` / `event`, `internal` flag, `author_role` `requester` / `staff` / `system`. Constraints: a note is always internal; an internal row is never authored by the requester. |
| `support_macros` | Canned replies (title, body, optional category). |

All three have RLS enabled and **no privileges for `anon` / `authenticated`**: every read and write goes through SECURITY DEFINER functions (`search_path = ''`). The SELECT policies are a second lock (own tickets, non-internal messages) should a grant ever be added.

Status machine: `open` (waiting on staff) → `pending` (staff replied, waiting on the requester; the requester's reply moves it back to `open`) → `resolved` (staff) → `closed` (requester or staff). `resolved`/`closed` can be reopened by the requester with a message until `support.reopen_days` after the close/resolve (this clears a rating), or by staff at any time. Replies are refused on resolved/closed requests until reopened.

Settings (`app_settings`): `limits.support_tickets_per_day` (5), `limits.support_messages_per_hour` (30), `support.reopen_days` (14), `support.first_response_target_hours` (24 — internal target that drives "overdue"; never promised to users).

## Requester RPCs (`authenticated`; each checks `auth.uid()` and only reaches the caller's own requests)
`support_create_ticket(_category, _subject, _body, _context)`, `support_my_tickets(_filter, _business, _before, _before_id, _limit)`, `support_get_ticket(_id)`, `support_reply(_id, _body)`, `support_close_ticket(_id)`, `support_reopen_ticket(_id, _body)`, `support_rate_ticket(_id, _rating, _comment)`.

- Text is plain text: subjects are single-line with tag-like sequences removed; bodies are stored as typed (control and bidi-override characters removed) and rendered by React as text.
- Context is validated: unknown keys are refused; `page` must be a same-site path; `transmission_id` must be visible to the caller; `report_id` must be a report the caller filed; `campaign_id` must be the caller's (or belong to the business in the same context); **`business_id` requires `public.is_business_member(business_id)`** (Business workstream; looked up with `to_regprocedure`, so business context is refused while that function does not exist).
- A request is private to the being who opened it — other members of the same business cannot read it.
- The requester view never contains internal rows, staff identities, priority, assignee or timing fields. "Not yours" and "does not exist" give the same `P0002`.
- Demo profiles and accounts scheduled for deletion cannot open requests. Rate limits raise `PT429`.

## Staff RPCs (`admin-console:` convention — `private.admin_require` first, so staff MFA + approved factors apply)
| RPC | Roles | Audited as |
|---|---|---|
| `admin_support_list(_status, _category, _assignee, _priority, _q, _overdue, _offset, _limit)` | super_admin, admin, support | — |
| `admin_support_get(_id)` | super_admin, admin, support | `support_ticket_view` (once per agent and ticket per 30 min) |
| `admin_support_staff()` | super_admin, admin, support | — |
| `admin_support_assign(_id, _assignee)` (null = unassign; assignee must be support-capable staff) | super_admin, admin, support | `support_assign` |
| `admin_support_reply(_id, _body, _status)` (`pending` default, `open`, `resolved`; first reply auto-assigns and sets `first_response_at`; notifies the requester) | super_admin, admin, support | `support_reply` |
| `admin_support_note(_id, _body)` (internal, never visible to the requester) | super_admin, admin, support | `support_note` |
| `admin_support_update(_id, _status, _priority, _category)` (resolve/close/reopen notify the requester) | super_admin, admin, support | `support_update` |
| `admin_support_macros()` | super_admin, admin, support | — |
| `admin_support_save_macro(_id, _title, _body, _category)`, `admin_support_delete_macro(_id)` | super_admin, admin, support | `support_macro_save`, `support_macro_delete` |
| `admin_support_stats(_days default 30)` | super_admin, admin, support, **analyst** | — (aggregates only) |

Moderators have no access to the desk; analysts get the aggregates only. Audit rows carry ticket number, message id and length — **never message text**.

### Privacy
The ticket view returns a minimal requester card: handle, display name, avatar, lineage (species), account status (+ suspension end), join date, post/follower/following counts, whether the email is confirmed, staff roles, number of support requests, reports filed and open reports against. **No email** — the UI offers the existing audited `admin_reveal_email` behind an explicit button. No sign-in data, no direct messages (no support function touches the messaging tables; the SQL test checks this). Related items resolve to ids, state and author only — never content.

### `admin_support_stats(_days)` JSON
```jsonc
{
  "generated_at": "2026-11-29T00:21:56Z",
  "window_days": 30,                         // _days clamped to 1–365
  "first_response_target_hours": 24,
  "open": 3,                                 // waiting on staff, now
  "pending": 1,                              // waiting on the requester, now
  "unassigned": 2,                           // open + pending without an assignee
  "overdue": 0,                              // open and waiting longer than the target
  "oldest_waiting_since": "2026-11-28T…",    // null when nothing is waiting
  "backlog_by_category": { "bug": 2, "billing_ads": 1 },   // open + pending; absent key = 0
  "backlog_by_priority": { "2": 1, "3": 2 },
  "created_in_window": 12,
  "awaiting_first_response": 2,              // created in the window, open, never answered
  "resolved_in_window": 7,
  "first_response": { "n": 9, "median_minutes": 42.5, "p90_minutes": 310.0, "within_target": 9 },   // tickets created in the window that were answered
  "resolution":     { "n": 7, "median_hours": 5.2, "p90_hours": 26.0 },                              // created → resolved_at, resolved in the window
  "satisfaction":   { "n": 4, "average": 4.5, "distribution": { "1": 0, "2": 0, "3": 0, "4": 2, "5": 2 } }  // rated in the window
}
```
Medians and averages are `null` when `n` is 0. A request the requester closes counts as resolved at that moment.

## Not built
- Email delivery of updates (no provider) — in-app notifications only.
- Attachments (no private bucket was added; requests are text only).
- Automatic closing of stale `pending`/`resolved` requests (no scheduler was added).
- Shared visibility of a business's requests among its members.
- Personal data export: `private.support_export(uid)` returns the caller's requests and the public part of their threads; it still has to be added to `export_my_data` (Profile workstream).
