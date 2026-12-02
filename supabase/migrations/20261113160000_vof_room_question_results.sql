-- Anonymous room results (frontline readiness, 2026-11-13). NOT APPLIED TO PRODUCTION. Written for review only.
--
-- What it stores: for each finished hosted room and each question it asked, how many phones answered, how many
-- picked each choice and how many were right, under a fresh random id and the calendar month. That is the room half
-- of docs/QUESTION-BANK-SPEC.md 8.9 (VOF-72, "Rooms and solo"), plus a right count the facilitator debrief reads.
-- No room code, nickname, device id, team, score, network address or time finer than the month is stored, and no
-- row points at a room. One game's rows share nothing but the month, so they cannot be joined back into a game.
--
-- Who can write: only the room's own host, while the relay still holds the room, once per room. The function checks
-- the host credential against vof_relay.rooms, refuses a second report through a flag on the room's own row (deleted
-- with the room), and caps every question's answers at the phones the relay registered for that room. That bounds a
-- forged report to what a real host with real joined phones could claim. It does not make counts trustworthy.
--
-- Who can read: nobody directly. The table has row security on, no policy and no client grant. The one read is an
-- admin-only function gated on the signed-in admin exactly as public.vrc_list_recaps is
-- (20260927160000_vof_recap_privacy_lockdown.sql).
--
-- Before this is applied: VOF-72 requires the Privacy page change in spec 8.9 to ship in the same release that starts
-- collection, with the owner's approval of the wording. The client report stays dormant until
-- VITE_ROOM_RESULTS_REPORTING=true (src/debrief/report-room-results.ts). Spec 8.9's text-version check against
-- vof_question_versions is not part of this file, because that table does not exist yet.

alter table vof_relay.rooms add column if not exists results_reported_at timestamptz;

create table public.vof_question_reports (
  report_id uuid primary key default gen_random_uuid(),
  month date not null,
  surface text not null default 'room',
  deck_id text not null,
  question_id text not null,
  text_version integer not null,
  kind text not null,
  answered integer not null,
  right_count integer not null,
  choice_counts jsonb not null,
  check (month = date_trunc('month', month)::date),
  check (surface = 'room'),
  check (deck_id ~ '^[a-z0-9-]{1,64}$'),
  check (question_id ~ '^[A-Za-z0-9_-]{1,64}$'),
  check (text_version between 1 and 1000),
  check (kind in ('binary', 'myth-among-three', 'estimate', 'order', 'which-patient')),
  check (answered between 1 and 1000),
  check (right_count between 0 and answered),
  check (jsonb_typeof(choice_counts) = 'object')
);
create index vof_question_reports_question_idx on public.vof_question_reports (deck_id, question_id, text_version, month);

alter table public.vof_question_reports enable row level security;
-- Supabase's default privileges grant new public tables to the client roles. Take every one of them back.
revoke all on table public.vof_question_reports from public, anon, authenticated;

create or replace function public.vof_report_room_results(p_request jsonb)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_room_id text;
  v_credential text;
  v_room record;
  v_phones integer;
  v_question jsonb;
  v_choice record;
  v_sum integer;
  v_answered integer;
  v_right integer;
  v_seen text[] := array[]::text[];
  v_key text;
  v_month date := date_trunc('month', now())::date;
  v_count integer := 0;
begin
  if p_request is null or jsonb_typeof(p_request) <> 'object' or octet_length(p_request::text) > 32768 then
    return jsonb_build_object('ok', false, 'error', 'Request is invalid or too large');
  end if;
  if (p_request - array['version', 'roomId', 'credential', 'questions']) <> '{}'::jsonb
    or not (p_request ?& array['version', 'roomId', 'credential', 'questions'])
    or p_request->'version' is distinct from '1'::jsonb then
    return jsonb_build_object('ok', false, 'error', 'Invalid request');
  end if;

  v_room_id := p_request->>'roomId';
  v_credential := p_request->>'credential';
  if v_room_id is null or v_room_id collate "C" !~ '^[A-Za-z0-9_-]{1,64}$'
    or v_credential is null or v_credential collate "C" !~ '^[A-Za-z0-9_-]{24,128}$' then
    return jsonb_build_object('ok', false, 'error', 'Invalid room');
  end if;

  select r.room_id, r.host_credential_hash, r.results_reported_at
    into v_room
    from vof_relay.rooms r
    where r.room_id = v_room_id and r.expires_at > now()
    for update;
  if not found or v_room.host_credential_hash <> extensions.digest(v_credential, 'sha256') then
    return jsonb_build_object('ok', false, 'error', 'Room is not open to this host');
  end if;
  if v_room.results_reported_at is not null then
    return jsonb_build_object('ok', false, 'error', 'Room already reported');
  end if;

  select count(*) into v_phones from vof_relay.devices d where d.room_id = v_room_id;

  if jsonb_typeof(p_request->'questions') <> 'array'
    or jsonb_array_length(p_request->'questions') not between 1 and 40 then
    return jsonb_build_object('ok', false, 'error', 'Invalid questions');
  end if;

  -- Validate every row before writing any: a report is accepted whole or not at all.
  for v_question in select value from jsonb_array_elements(p_request->'questions') loop
    if jsonb_typeof(v_question) <> 'object'
      or (v_question - array['deckId', 'questionId', 'textVersion', 'kind', 'answered', 'right', 'choices']) <> '{}'::jsonb
      or not (v_question ?& array['deckId', 'questionId', 'textVersion', 'kind', 'answered', 'right', 'choices'])
      or jsonb_typeof(v_question->'deckId') <> 'string' or (v_question->>'deckId') !~ '^[a-z0-9-]{1,64}$'
      or jsonb_typeof(v_question->'questionId') <> 'string' or (v_question->>'questionId') !~ '^[A-Za-z0-9_-]{1,64}$'
      or jsonb_typeof(v_question->'kind') <> 'string'
      or (v_question->>'kind') not in ('binary', 'myth-among-three', 'estimate', 'order', 'which-patient')
      or jsonb_typeof(v_question->'textVersion') <> 'number' or (v_question->>'textVersion') !~ '^[0-9]{1,4}$'
      or jsonb_typeof(v_question->'answered') <> 'number' or (v_question->>'answered') !~ '^[0-9]{1,4}$'
      or jsonb_typeof(v_question->'right') <> 'number' or (v_question->>'right') !~ '^[0-9]{1,4}$'
      or jsonb_typeof(v_question->'choices') <> 'object' then
      return jsonb_build_object('ok', false, 'error', 'Invalid question row');
    end if;
    v_answered := (v_question->>'answered')::integer;
    v_right := (v_question->>'right')::integer;
    if (v_question->>'textVersion')::integer not between 1 and 1000
      or v_answered < 1 or v_answered > v_phones or v_right > v_answered then
      return jsonb_build_object('ok', false, 'error', 'Counts are out of range');
    end if;
    v_sum := 0;
    for v_choice in select key, value from jsonb_each(v_question->'choices') loop
      if v_choice.key !~ '^(true|false|[a-f]|[a-f](-[a-f]){2,5})$'
        or jsonb_typeof(v_choice.value) <> 'number' or (v_choice.value #>> '{}') !~ '^[0-9]{1,4}$' then
        return jsonb_build_object('ok', false, 'error', 'Invalid choice count');
      end if;
      v_sum := v_sum + (v_choice.value #>> '{}')::integer;
    end loop;
    if v_sum <> v_answered then
      return jsonb_build_object('ok', false, 'error', 'Choice counts do not add up');
    end if;
    v_key := (v_question->>'deckId') || ':' || (v_question->>'questionId');
    if v_key = any(v_seen) then
      return jsonb_build_object('ok', false, 'error', 'A question is listed twice');
    end if;
    v_seen := v_seen || v_key;
  end loop;

  for v_question in select value from jsonb_array_elements(p_request->'questions') loop
    insert into public.vof_question_reports (month, surface, deck_id, question_id, text_version, kind, answered, right_count, choice_counts)
    values (
      v_month,
      'room',
      v_question->>'deckId',
      v_question->>'questionId',
      (v_question->>'textVersion')::integer,
      v_question->>'kind',
      (v_question->>'answered')::integer,
      (v_question->>'right')::integer,
      v_question->'choices'
    );
    v_count := v_count + 1;
  end loop;

  update vof_relay.rooms set results_reported_at = now() where room_id = v_room_id;
  return jsonb_build_object('ok', true, 'stored', v_count);
end;
$$;

revoke all on function public.vof_report_room_results(jsonb) from public, anon, authenticated;
grant execute on function public.vof_report_room_results(jsonb) to anon, authenticated;

-- The one read, for the admin account only, gated the same way as public.vrc_list_recaps.
create or replace function public.vof_list_question_reports(p_since date default null, p_limit integer default 500)
returns table (month date, deck_id text, question_id text, text_version integer, kind text, answered integer, right_count integer, choice_counts jsonb)
language plpgsql
security definer
stable
set search_path = ''
as $$
declare
  v_admin_id constant uuid := 'c6ab493f-5438-44fc-9ffc-4e9eb8a52bfd';
  v_confirmed boolean;
begin
  if auth.uid() is distinct from v_admin_id then
    raise exception 'not authorized' using errcode = '42501';
  end if;
  select (u.email_confirmed_at is not null) into v_confirmed
    from auth.users u
    where u.id = v_admin_id;
  if coalesce(v_confirmed, false) is not true then
    raise exception 'not authorized' using errcode = '42501';
  end if;
  return query
    select q.month, q.deck_id, q.question_id, q.text_version, q.kind, q.answered, q.right_count, q.choice_counts
    from public.vof_question_reports q
    where p_since is null or q.month >= p_since
    order by q.month desc, q.deck_id, q.question_id
    limit greatest(1, least(p_limit, 5000));
end;
$$;

revoke all on function public.vof_list_question_reports(date, integer) from public, anon, authenticated;
grant execute on function public.vof_list_question_reports(date, integer) to authenticated;
