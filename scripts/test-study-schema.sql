-- Temporary test database only. Auth UUIDs stand in for two signed-in members.
create schema auth;
create role anon;
create role authenticated;
create table auth.users(id uuid primary key);
create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid $$;
grant usage on schema auth to authenticated;
\ir ../supabase/migrations/202612130001_reawaken.sql
\ir ../supabase/migrations/202612140002_waypost.sql
\ir ../supabase/migrations/202612160001_circle_management.sql
insert into auth.users values ('00000000-0000-0000-0000-000000000001'),('00000000-0000-0000-0000-000000000002');
set role authenticated;
set request.jwt.claim.sub='00000000-0000-0000-0000-000000000001';
select public.create_study_group('Algorithms') as gid \gset
select invite as code from public.study_groups \gset
select public.begin_study(:'gid',25) as sid \gset
insert into public.daily_actions(title,kind,planned_for) values('Walk','Movement',current_date);
set request.jwt.claim.sub='00000000-0000-0000-0000-000000000002';
do $$ begin
  if exists(select from public.study_groups) or exists(select from public.daily_actions) or exists(select from public.study_sessions) then raise exception 'Private data visible to nonmember'; end if;
end $$;
select public.join_study_group(:'code');
select public.begin_study(:'gid',15) = :'sid'::uuid as same_room \gset
\if :same_room
\else
\quit 1
\endif
select public.finish_study(id) from public.study_visits;
do $$ begin
  if (select count(*) from public.study_visits where finished_at is not null) <> 1 then raise exception 'Expected one finished visit'; end if;
end $$;

select public.trail_command('state','{"timezone":"UTC"}');
select public.trail_command('quest');
select public.trail_command('create');
insert into public.daily_actions(title,kind,planned_for) values ('Read','Task',current_date);
update public.daily_actions set done=true where title='Read';
do $$ declare game jsonb; begin
 game:=public.trail_command('state');
 if (game->'hero'->>'xp')::int<>18 or (game->'battles'->0->>'hp')::int<>54 then raise exception 'Incorrect award %',game; end if;
end $$;

update public.daily_actions set done=true where title='Read';
insert into public.daily_actions(title,kind,planned_for) select 'practice '||i,'Task',current_date from generate_series(1,9) i;
update public.daily_actions set done=true where title like 'practice %';
do $$ declare game jsonb; begin
 game:=public.trail_command('state');
 if (game->'hero'->>'xp')::int<>144 or (game->'hero'->>'blade')::int<>1 then raise exception 'Quest or cap failed'; end if;
end $$;
select public.trail_command('leave',jsonb_build_object('id',public.trail_command('state')->'battles'->0->>'id'));
select public.trail_command('create',jsonb_build_object('room',:'gid'));
select public.trail_command('state')->'battles'->0->>'id' as battle_id \gset
set request.jwt.claim.sub='00000000-0000-0000-0000-000000000001';
select public.trail_command('join',jsonb_build_object('id',:'battle_id'));
set request.jwt.claim.sub='00000000-0000-0000-0000-000000000002';
select public.trail_command('start',jsonb_build_object('id',:'battle_id'));
do $$ begin
 if (public.trail_command('state')->'battles'->0->>'maximum')::int<>120 then raise exception 'Team scaling failed'; end if;
end $$;

do $$ declare gid uuid; begin
 select id into strict gid from public.study_groups;
 begin
   perform public.manage_circle(gid,'delete');
   raise exception 'Member unexpectedly deleted circle';
 exception when raise_exception then
   if sqlerrm <> 'Circle change not allowed' then raise; end if;
 end;
end $$;
select public.manage_circle(:'gid','leave');
set request.jwt.claim.sub='00000000-0000-0000-0000-000000000001';
select public.manage_circle(:'gid','delete');
reset role;
do $$ begin
 if exists(select from public.study_groups) then raise exception 'Circle still exists'; end if;
 if (select count(*) from public.study_visits)<>2 then raise exception 'Study history lost'; end if;
end $$;
