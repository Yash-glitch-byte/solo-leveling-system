begin;
create table public.study_groups (
  id uuid primary key default gen_random_uuid(),
  name text not null check (length(trim(name)) between 1 and 60),
  invite uuid not null unique default gen_random_uuid()
);
create table public.study_members (
  group_id uuid not null references public.study_groups on delete cascade,
  user_id uuid not null references auth.users on delete cascade,
  primary key(group_id,user_id)
);
create table public.daily_actions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users on delete cascade,
  title text not null check (length(trim(title)) between 1 and 120),
  kind text not null check (kind in ('Task','Movement')),
  planned_for date not null,
  done boolean not null default false,
  created_at timestamptz not null default now()
);
create index daily_actions_owner_date on public.daily_actions(user_id,planned_for);
create table public.study_sessions (
  id uuid primary key default gen_random_uuid(),
  group_id uuid references public.study_groups on delete cascade,
  host_id uuid not null references auth.users on delete cascade,
  started_at timestamptz not null default now(),
  ends_at timestamptz not null check (ends_at > started_at)
);
create index study_sessions_group_end on public.study_sessions(group_id,ends_at);
create table public.study_visits (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users on delete cascade,
  session_id uuid not null references public.study_sessions on delete cascade,
  joined_at timestamptz not null default now(),
  finished_at timestamptz,
  unique (user_id, session_id)
);
create unique index one_active_visit on public.study_visits(user_id) where finished_at is null;
alter table public.study_groups enable row level security;
alter table public.study_members enable row level security;
alter table public.daily_actions enable row level security;
alter table public.study_sessions enable row level security;
alter table public.study_visits enable row level security;
revoke all on public.study_groups, public.study_members, public.daily_actions, public.study_sessions, public.study_visits from public, anon, authenticated;
grant select on public.study_groups, public.study_members, public.daily_actions, public.study_sessions, public.study_visits to authenticated;
grant insert(title,kind,planned_for), update(done,planned_for), delete on public.daily_actions to authenticated;
create policy own_memberships on public.study_members for select to authenticated using (user_id=auth.uid());
create policy group_members on public.study_groups for select to authenticated using
  (exists(select 1 from public.study_members m where m.group_id=id and m.user_id=auth.uid()));
create policy own_actions on public.daily_actions to authenticated using(user_id=auth.uid()) with check(user_id=auth.uid());
create policy session_access on public.study_sessions for select to authenticated using
  (host_id=auth.uid() or exists(select 1 from public.study_members m where m.group_id=study_sessions.group_id and m.user_id=auth.uid()));
create policy own_visits on public.study_visits for select to authenticated using(user_id=auth.uid());

create function public.create_study_group(group_name text) returns uuid language plpgsql security definer set search_path='' as $$
declare gid uuid;
begin
  insert into public.study_groups(name) values(trim(group_name)) returning id into gid;
  insert into public.study_members values(gid,auth.uid());
  return gid;
end $$;
create function public.join_study_group(invite_code uuid) returns uuid language plpgsql security definer set search_path='' as $$
declare gid uuid;
begin
  select id into strict gid from public.study_groups where invite=invite_code;
  insert into public.study_members values(gid,auth.uid()) on conflict do nothing;
  return gid;
end $$;
create function public.begin_study(room uuid, minutes integer) returns uuid language plpgsql security definer set search_path='' as $$
declare sid uuid;
begin
  if minutes is null or minutes not in (15,25,50) then raise exception 'Choose 15, 25 or 50 minutes'; end if;
  if room is not null then
    perform 1 from public.study_members where group_id=room and user_id=auth.uid();
    if not found then raise exception 'Join this group first'; end if;
    perform 1 from public.study_groups where id=room for update;
    select id into sid from public.study_sessions where group_id=room and ends_at>now() order by started_at desc limit 1;
  end if;
  if sid is null then
    insert into public.study_sessions(group_id,host_id,ends_at) values(room,auth.uid(),now()+make_interval(mins=>minutes)) returning id into sid;
  end if;
  insert into public.study_visits(user_id,session_id) values(auth.uid(),sid);
  return sid;
end $$;
create function public.finish_study(visit uuid) returns void language sql security definer set search_path='' as $$
  update public.study_visits v set finished_at=least(now(),s.ends_at)
  from public.study_sessions s where s.id=v.session_id and v.id=visit and v.user_id=auth.uid() and v.finished_at is null
$$;
revoke all on function public.create_study_group(text), public.join_study_group(uuid), public.begin_study(uuid,integer), public.finish_study(uuid) from public,anon;
grant execute on function public.create_study_group(text), public.join_study_group(uuid), public.begin_study(uuid,integer), public.finish_study(uuid) to authenticated;
commit;