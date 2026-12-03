-- SoundTwin schema (all phases). Row-level security is ON for every table.
--
-- Auth model: SoundTwin uses its own Last.fm login (Supabase Auth has no Last.fm
-- provider). The Next.js server checks a signed session cookie and talks to the
-- database with the service role key, which bypasses RLS. The anon key therefore
-- gets NO access to private tables: only the public city list is readable.
-- Realtime (phase 2+) will use short-lived JWTs minted by the server whose `sub`
-- is the SoundTwin user id; the policies below that use auth.uid() are written
-- for that.

create extension if not exists "pgcrypto";

-- ───────────────────────── cities ─────────────────────────
create table public.cities (
  id          bigint primary key,           -- GeoNames id
  name        text not null,
  country     char(2) not null,             -- ISO 3166-1 alpha-2
  lat         double precision not null,
  lng         double precision not null,
  population  integer not null default 0
);
create index cities_name_lower_idx on public.cities (lower(name) text_pattern_ops);
create index cities_population_idx on public.cities (population desc);

-- ───────────────────────── users ─────────────────────────
create table public.users (
  id                   uuid primary key default gen_random_uuid(),
  lastfm_username      text not null unique,
  lastfm_session_key   text not null,       -- AES-256-GCM encrypted, see src/lib/crypto.ts
  spotify_id           text unique,
  display_name         text not null,
  avatar_url           text,
  city_id              bigint references public.cities(id),
  hide_from_matching   boolean not null default false,
  hide_live_listening  boolean not null default false,
  private_until        timestamptz,
  twin_id              uuid references public.users(id) on delete set null,
  twin_score           smallint,
  onboarded_at         timestamptz,
  last_seen_at         timestamptz not null default now(),
  created_at           timestamptz not null default now()
);
create index users_city_idx on public.users (city_id);

-- ───────────────────────── taste ─────────────────────────
create table public.taste_profiles (
  user_id          uuid primary key references public.users(id) on delete cascade,
  top_artists      jsonb not null default '[]',   -- [{name,key,rank,weight,playcount}]
  recent_artists   jsonb not null default '[]',   -- 1-month list
  top_tracks       jsonb not null default '[]',
  tag_vector       jsonb not null default '{}',
  plays_per_month  integer not null default 0,
  hours_histogram  jsonb not null default '[]',
  wrapped_tag      text,
  sources          text[] not null default '{lastfm}',
  artist_count     integer not null default 0,
  refreshed_at     timestamptz not null default now()
);

-- Shared Last.fm tag cache (artist.getTopTags), refreshed every 7 days.
create table public.artist_tags (
  artist_key  text primary key,
  name        text not null,
  tags        jsonb not null default '[]',
  fetched_at  timestamptz not null default now()
);

create table public.matches (
  user_id         uuid not null references public.users(id) on delete cascade,
  other_id        uuid not null references public.users(id) on delete cascade,
  score           smallint not null check (score between 0 and 99),
  artist_score    real not null,
  track_score     real not null,
  genre_score     real not null,
  rhythm_score    real not null,
  shared_artists  text[] not null default '{}',
  shared_tracks   text[] not null default '{}',
  computed_at     timestamptz not null default now(),
  primary key (user_id, other_id),
  check (user_id <> other_id)
);
create index matches_user_score_idx on public.matches (user_id, score desc);

-- ───────────────────────── social ─────────────────────────
create table public.follows (
  follower_id  uuid not null references public.users(id) on delete cascade,
  followee_id  uuid not null references public.users(id) on delete cascade,
  created_at   timestamptz not null default now(),
  primary key (follower_id, followee_id),
  check (follower_id <> followee_id)
);
create index follows_followee_idx on public.follows (followee_id);

create table public.now_playing (
  user_id      uuid primary key references public.users(id) on delete cascade,
  track        text,
  artist       text,
  artwork_url  text,
  is_live      boolean not null default false,
  played_at    timestamptz,
  updated_at   timestamptz not null default now()
);

create table public.conversations (
  id               uuid primary key default gen_random_uuid(),
  user_a           uuid not null references public.users(id) on delete cascade,
  user_b           uuid not null references public.users(id) on delete cascade,
  last_message_at  timestamptz not null default now(),
  unique (user_a, user_b),
  check (user_a < user_b)
);

create table public.notifications (
  id          uuid primary key default gen_random_uuid(),
  user_id     uuid not null references public.users(id) on delete cascade,
  kind        text not null,              -- new_twin, twin_live, request_approved, ...
  payload     jsonb not null default '{}',
  read_at     timestamptz,
  created_at  timestamptz not null default now()
);
create index notifications_user_idx on public.notifications (user_id, created_at desc);

create table public.reports (
  id           uuid primary key default gen_random_uuid(),
  reporter_id  uuid not null references public.users(id) on delete cascade,
  target_kind  text not null check (target_kind in ('user','party','message')),
  target_id    uuid not null,
  reason       text,
  created_at   timestamptz not null default now()
);

create table public.blocks (
  blocker_id  uuid not null references public.users(id) on delete cascade,
  blocked_id  uuid not null references public.users(id) on delete cascade,
  created_at  timestamptz not null default now(),
  primary key (blocker_id, blocked_id)
);

-- ───────────────────────── parties (phase 3) ─────────────────────────
create table public.parties (
  id             uuid primary key default gen_random_uuid(),
  host_id        uuid not null references public.users(id) on delete cascade,
  name           text not null check (char_length(name) between 1 and 80),
  cover          text,
  type           text not null check (type in ('synced','now_playing')),
  tags           text[] not null default '{}',
  city_id        bigint references public.cities(id),
  hide_city      boolean not null default false,
  visibility     text not null default 'public' check (visibility in ('public','friends','invite')),
  invite_code    text unique,
  request_mode   text not null default 'open' check (request_mode in ('open','approval','off')),
  status         text not null default 'live' check (status in ('live','paused','ended')),
  max_listeners  integer not null default 200,
  started_at     timestamptz not null default now(),
  paused_at      timestamptz,
  ended_at       timestamptz
);
create index parties_live_idx on public.parties (status) where status <> 'ended';

create table public.party_members (
  party_id   uuid not null references public.parties(id) on delete cascade,
  user_id    uuid not null references public.users(id) on delete cascade,
  role       text not null default 'listener' check (role in ('host','cohost','listener')),
  muted      boolean not null default false,
  banned     boolean not null default false,
  joined_at  timestamptz not null default now(),
  left_at    timestamptz,
  primary key (party_id, user_id)
);

create table public.party_state (
  party_id           uuid primary key references public.parties(id) on delete cascade,
  current_video_id   text,
  current_item_id    uuid,
  started_at         timestamptz,
  paused             boolean not null default true,
  position_at_pause  real not null default 0,
  updated_by         uuid references public.users(id),
  updated_at         timestamptz not null default now()
);

create table public.queue_items (
  id         uuid primary key default gen_random_uuid(),
  party_id   uuid not null references public.parties(id) on delete cascade,
  video_id   text not null,
  title      text not null,
  artist     text,
  thumb      text,
  duration_s integer,
  added_by   uuid references public.users(id) on delete set null,
  position   integer not null,
  status     text not null default 'queued' check (status in ('queued','playing','played')),
  created_at timestamptz not null default now()
);
create index queue_items_party_idx on public.queue_items (party_id, status, position);

create table public.song_requests (
  id            uuid primary key default gen_random_uuid(),
  party_id      uuid not null references public.parties(id) on delete cascade,
  requester_id  uuid not null references public.users(id) on delete cascade,
  video_id      text not null,
  title         text not null,
  thumb         text,
  status        text not null default 'pending' check (status in ('pending','approved','rejected')),
  upvotes       integer not null default 0,
  created_at    timestamptz not null default now()
);
create index song_requests_party_idx on public.song_requests (party_id, status, upvotes desc);

create table public.request_votes (
  request_id  uuid not null references public.song_requests(id) on delete cascade,
  user_id     uuid not null references public.users(id) on delete cascade,
  primary key (request_id, user_id)
);

create table public.messages (
  id               uuid primary key default gen_random_uuid(),
  party_id         uuid references public.parties(id) on delete cascade,
  conversation_id  uuid references public.conversations(id) on delete cascade,
  sender_id        uuid not null references public.users(id) on delete cascade,
  body             text check (char_length(body) <= 1000),
  song_card        jsonb,
  created_at       timestamptz not null default now(),
  check ((party_id is null) <> (conversation_id is null))
);
create index messages_party_idx on public.messages (party_id, created_at);
create index messages_conv_idx on public.messages (conversation_id, created_at);

-- ───────────────────────── row-level security ─────────────────────────
alter table public.cities          enable row level security;
alter table public.users           enable row level security;
alter table public.taste_profiles  enable row level security;
alter table public.artist_tags     enable row level security;
alter table public.matches         enable row level security;
alter table public.follows         enable row level security;
alter table public.now_playing     enable row level security;
alter table public.conversations   enable row level security;
alter table public.notifications   enable row level security;
alter table public.reports         enable row level security;
alter table public.blocks          enable row level security;
alter table public.parties         enable row level security;
alter table public.party_members   enable row level security;
alter table public.party_state     enable row level security;
alter table public.queue_items     enable row level security;
alter table public.song_requests   enable row level security;
alter table public.request_votes   enable row level security;
alter table public.messages        enable row level security;

-- Public reference data.
create policy "cities are public" on public.cities for select using (true);

-- Read-only policies for signed-in Realtime clients (JWT sub = users.id).
-- All writes go through the server (service role), which checks roles.
create policy "own notifications" on public.notifications for select using (user_id = auth.uid());
create policy "own matches" on public.matches for select using (user_id = auth.uid());
create policy "public live parties" on public.parties for select
  using (visibility = 'public' and status <> 'ended' or host_id = auth.uid());
create policy "party state for members" on public.party_state for select
  using (exists (select 1 from public.party_members m where m.party_id = party_state.party_id and m.user_id = auth.uid() and not m.banned));
create policy "queue for members" on public.queue_items for select
  using (exists (select 1 from public.party_members m where m.party_id = queue_items.party_id and m.user_id = auth.uid() and not m.banned));
create policy "requests for members" on public.song_requests for select
  using (exists (select 1 from public.party_members m where m.party_id = song_requests.party_id and m.user_id = auth.uid() and not m.banned));
create policy "party chat for members" on public.messages for select
  using (
    (party_id is not null and exists (select 1 from public.party_members m where m.party_id = messages.party_id and m.user_id = auth.uid() and not m.banned))
    or (conversation_id is not null and exists (select 1 from public.conversations c where c.id = messages.conversation_id and auth.uid() in (c.user_a, c.user_b)))
  );
-- users, taste_profiles, artist_tags, follows, now_playing, conversations,
-- reports, blocks, party_members, request_votes: no anon/authenticated policies
-- (server-only access).

-- Make the new tables visible to the Supabase API right away.
notify pgrst, 'reload schema';
