begin;
alter table public.study_groups add column creator_id uuid references auth.users on delete set null;
alter table public.study_groups alter column creator_id set default auth.uid();
update public.study_groups g set creator_id=(select m.user_id from public.study_members m where m.group_id=g.id limit 1)
where (select count(*) from public.study_members m where m.group_id=g.id)=1;
create function public.can_delete_circle(g public.study_groups) returns boolean
language sql stable set search_path='' as $$ select coalesce(g.creator_id=auth.uid(),false) $$;
create policy participant_history on public.study_sessions for select to authenticated using
(exists(select 1 from public.study_visits v where v.session_id=study_sessions.id and v.user_id=auth.uid()));
create function public.manage_circle(circle_id uuid, operation text) returns void
language plpgsql security definer set search_path='' as $$
declare g public.study_groups;
begin
 select * into g from public.study_groups where id=circle_id for update;
 if not found or auth.uid() is null or not exists(select 1 from public.study_members where group_id=g.id and user_id=auth.uid()) then raise exception 'Circle unavailable'; end if;
 if operation='delete' and g.creator_id=auth.uid() then
   update public.study_sessions set group_id=null where group_id=g.id;
   update public.trail_battles set room=null,state=case when state in ('active','recruiting') then 'expired' else state end where room=g.id;
   delete from public.study_groups where id=g.id;
 elsif operation='leave' and g.creator_id is distinct from auth.uid() then
   delete from public.study_members where group_id=g.id and user_id=auth.uid();
   if g.creator_id is null and (select count(*) from public.study_members where group_id=g.id)=1 then
     update public.study_groups set creator_id=(select user_id from public.study_members where group_id=g.id) where id=g.id;
   end if;
 else raise exception 'Circle change not allowed'; end if;
end $$;
revoke all on function public.can_delete_circle(public.study_groups),public.manage_circle(uuid,text) from public,anon;
grant execute on function public.can_delete_circle(public.study_groups),public.manage_circle(uuid,text) to authenticated;
commit;