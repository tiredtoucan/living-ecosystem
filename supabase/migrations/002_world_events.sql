-- Allow 'world_event' entries in ecosystem_events for live atmosphere triggers

alter table public.ecosystem_events
  drop constraint if exists ecosystem_events_event_type_check;

alter table public.ecosystem_events
  add constraint ecosystem_events_event_type_check
  check (event_type in ('spawn', 'breed', 'hunt', 'extinct', 'world_event'));
