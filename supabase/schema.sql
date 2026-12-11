-- 메타타운 Supabase 스키마
-- Supabase 대시보드 → SQL Editor 에 이 파일 전체를 붙여 실행하세요.
--
-- 주의: 현재는 카카오 로그인을 앱에서 직접 처리하므로 anon 키로 읽기/쓰기를 허용한다.
--       운영 단계에서는 Supabase Auth 또는 서버 API로 권한을 좁혀야 한다.

create table if not exists public.members (
  id text primary key,
  nickname text not null,
  provider text not null default 'kakao',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.servers (
  id text primary key,
  name text not null,
  theme_id text not null,
  owner text not null,
  owner_id text not null,
  shared boolean not null default true,
  created_at timestamptz not null default now()
);

create table if not exists public.guestbook (
  id text primary key,
  author_id text,
  author_name text not null,
  text text not null,
  created_at timestamptz not null default now()
);

create table if not exists public.chat_rank (
  member_id text primary key,
  nickname text not null,
  count integer not null default 0,
  updated_at timestamptz not null default now()
);

create table if not exists public.desk_notes (
  member_id text primary key,
  nickname text not null,
  text text not null default '',
  seat_date text,
  updated_at timestamptz not null default now()
);

create index if not exists servers_created_at_idx on public.servers (created_at desc);
create index if not exists guestbook_created_at_idx on public.guestbook (created_at desc);
create index if not exists chat_rank_count_idx on public.chat_rank (count desc);

alter table public.members enable row level security;
alter table public.servers enable row level security;
alter table public.guestbook enable row level security;
alter table public.chat_rank enable row level security;
alter table public.desk_notes enable row level security;

drop policy if exists "members read" on public.members;
drop policy if exists "members write" on public.members;
create policy "members read" on public.members for select using (true);
create policy "members write" on public.members for insert with check (true);
create policy "members update" on public.members for update using (true) with check (true);

drop policy if exists "servers read" on public.servers;
drop policy if exists "servers insert" on public.servers;
drop policy if exists "servers update" on public.servers;
drop policy if exists "servers delete" on public.servers;
create policy "servers read" on public.servers for select using (true);
create policy "servers insert" on public.servers for insert with check (true);
create policy "servers update" on public.servers for update using (true) with check (true);
create policy "servers delete" on public.servers for delete using (true);

drop policy if exists "guestbook read" on public.guestbook;
drop policy if exists "guestbook insert" on public.guestbook;
create policy "guestbook read" on public.guestbook for select using (true);
create policy "guestbook insert" on public.guestbook for insert with check (true);

drop policy if exists "chat_rank read" on public.chat_rank;
drop policy if exists "chat_rank insert" on public.chat_rank;
drop policy if exists "chat_rank update" on public.chat_rank;
create policy "chat_rank read" on public.chat_rank for select using (true);
create policy "chat_rank insert" on public.chat_rank for insert with check (true);
create policy "chat_rank update" on public.chat_rank for update using (true) with check (true);

drop policy if exists "desk_notes read" on public.desk_notes;
drop policy if exists "desk_notes insert" on public.desk_notes;
drop policy if exists "desk_notes update" on public.desk_notes;
create policy "desk_notes read" on public.desk_notes for select using (true);
create policy "desk_notes insert" on public.desk_notes for insert with check (true);
create policy "desk_notes update" on public.desk_notes for update using (true) with check (true);

-- 채팅 횟수 원자적 증가
create or replace function public.bump_chat(p_member_id text, p_nickname text)
returns void
language sql
security definer
set search_path = public
as $$
  insert into public.chat_rank (member_id, nickname, count)
  values (p_member_id, p_nickname, 1)
  on conflict (member_id) do update
    set count = public.chat_rank.count + 1,
        nickname = excluded.nickname,
        updated_at = now();
$$;

-- 1F 로비 공지문 (서버별)
create table if not exists public.notices (
  server_id text primary key,
  title text not null default '',
  body text not null default '',
  updated_at timestamptz not null default now()
);

alter table public.notices enable row level security;

drop policy if exists "notices read" on public.notices;
drop policy if exists "notices insert" on public.notices;
drop policy if exists "notices update" on public.notices;
create policy "notices read" on public.notices for select using (true);
create policy "notices insert" on public.notices for insert with check (true);
create policy "notices update" on public.notices for update using (true) with check (true);

-- 3F 임원실 쪽지함 (방=직책별, 열람 제한은 화면에서 처리)
create table if not exists public.mailbox_notes (
  id text primary key,
  room text not null,
  owner text not null,
  author_name text not null,
  text text not null,
  created_at timestamptz not null default now()
);

create index if not exists mailbox_notes_room_idx on public.mailbox_notes (room, created_at);

alter table public.mailbox_notes enable row level security;

drop policy if exists "mailbox read" on public.mailbox_notes;
drop policy if exists "mailbox insert" on public.mailbox_notes;
drop policy if exists "mailbox delete" on public.mailbox_notes;
create policy "mailbox read" on public.mailbox_notes for select using (true);
create policy "mailbox insert" on public.mailbox_notes for insert with check (true);
create policy "mailbox delete" on public.mailbox_notes for delete using (true);
