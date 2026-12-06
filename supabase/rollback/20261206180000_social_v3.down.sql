-- Rollback of 20261206180000_social_v3.sql (and the scheduler job).
do $$ begin perform cron.unschedule('alienbook-publish-scheduled'); exception when others then null; end $$;
drop function if exists public.rate_cosmic_note(uuid, boolean), public.add_cosmic_note(uuid, text, text, text), public.get_cosmic_notes(uuid), private.cosmic_note_json(public.cosmic_notes, uuid);
drop table if exists public.cosmic_note_ratings, public.cosmic_notes;
drop function if exists private.publish_scheduled(), public.cancel_scheduled_transmission(uuid), public.schedule_transmission(text, text[], text[], text, text, uuid, timestamptz);
drop table if exists public.scheduled_transmissions;
drop function if exists public.rsvp_gathering(uuid, text), public.cancel_gathering(uuid), public.create_gathering(text, text, timestamptz, timestamptz, text, text, text, text, text, integer),
  public.get_gathering(uuid), public.get_gatherings(text, integer), private.gathering_json(public.gatherings, uuid);
drop table if exists public.gathering_rsvps, public.gatherings;
