-- Alienbook production readiness — migration 1/8
-- Extends the existing app_role enum (admin, moderator, user) with the staff roles the admin
-- console needs. Enum values must be committed before they can be used, so this runs alone.
-- Additive only. Rollback: enum values cannot be dropped in Postgres; unused values are harmless.

alter type public.app_role add value if not exists 'super_admin';
alter type public.app_role add value if not exists 'support';
alter type public.app_role add value if not exists 'analyst';
