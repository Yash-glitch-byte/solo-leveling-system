-- Temporary test database only. Auth UUIDs stand in for two signed-in members.
create schema auth;
create role anon;
create role authenticated;
create table auth.users(id uuid primary key);
create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid $$;
grant usage on schema auth to authenticated;
\ir ../supabase/migrations/202612130001_reawaken.sql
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
