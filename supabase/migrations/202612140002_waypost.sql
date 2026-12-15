begin;
alter table public.daily_actions add column effort text not null default 'standard' check(effort in ('easy','standard','hard'));
grant insert(effort) on public.daily_actions to authenticated;
create table public.trail_heroes (
 user_id uuid primary key references auth.users on delete cascade, xp integer not null default 0, hp integer not null default 100 check(hp between 1 and 100),
 gold integer not null default 0, blade integer not null default 0, equipped boolean not null default true, durability integer not null default 0,
 clears integer not null default 0, completed integer not null default 0, quest_start integer, tz text not null default 'UTC', damage_from timestamptz,
 palette text not null default 'jade' check(palette in ('jade','ember','iris'))
);
create table public.trail_battles (
 id uuid primary key default gen_random_uuid(), host uuid references auth.users on delete set null, room uuid references public.study_groups on delete cascade,
 state text not null check(state in ('recruiting','active','cleared','expired')), hp integer not null default 60, maximum integer not null default 60,
 ends timestamptz not null default now()+interval '7 days'
);
create table public.trail_party (
 battle uuid references public.trail_battles on delete cascade, member uuid references auth.users on delete cascade, damage integer not null default 0,
 primary key(battle,member)
);
create table public.trail_rewards (
 action_id uuid primary key, player uuid references auth.users on delete cascade, earned_day date not null, xp integer not null, hp integer not null,
 gold integer not null, damage integer not null, awarded_at timestamptz not null default now()
);
create index trail_rewards_day on public.trail_rewards(player,earned_day);
create table public.trail_habits (
 id uuid primary key default gen_random_uuid(), player uuid not null references auth.users on delete cascade, title text not null check(length(trim(title)) between 1 and 120),
 effort text not null check(effort in ('easy','standard','hard')), kind text not null check(kind in ('Movement','Task')), weekdays integer not null check(weekdays between 1 and 127),
 next_date date not null, enabled boolean not null default true
);
alter table public.daily_actions add column skipped boolean not null default false;
alter table public.daily_actions add column habit_id uuid references public.trail_habits on delete set null;
create unique index trail_habit_date on public.daily_actions(habit_id,planned_for) where habit_id is not null;
create table public.trail_misses(player uuid references auth.users on delete cascade, habit uuid references public.trail_habits on delete cascade, day date, loss integer not null, primary key(habit,day));
alter table public.trail_heroes enable row level security;
alter table public.trail_battles enable row level security;
alter table public.trail_party enable row level security;
alter table public.trail_rewards enable row level security;
alter table public.trail_habits enable row level security;
alter table public.trail_misses enable row level security;
revoke all on public.trail_heroes,public.trail_battles,public.trail_party,public.trail_rewards,public.trail_habits,public.trail_misses from anon,authenticated,public;
grant select on public.trail_rewards to authenticated;
create policy own_rewards on public.trail_rewards for select to authenticated using(player=auth.uid());

create function public.trail_award() returns trigger language plpgsql security definer set search_path=public,pg_temp as $$
declare h trail_heroes; b trail_battles; n integer; x integer:=0; g integer:=0; heal integer:=0; hit integer:=0; d date;
begin
 if new.done=old.done then return new; end if;
 if old.done then raise exception 'Completed activities are final'; end if;
 insert into trail_heroes(user_id) values(new.user_id) on conflict do nothing;
 select * into strict h from trail_heroes where user_id=new.user_id for update;
 d:=(now() at time zone h.tz)::date;
 if new.skipped then raise exception 'Activity was skipped'; end if;
 if new.planned_for=d-1 and now()<((d+time '02:00') at time zone h.tz) then d:=d-1; end if;
 if new.planned_for<>d then raise exception 'Move the activity to today first'; end if;
 select count(*) into n from trail_rewards where player=h.user_id and earned_day=d and xp>0;
 if n<8 then
  x:=case new.effort when 'easy' then 8 when 'hard' then 32 else 18 end;
  g:=case new.effort when 'easy' then 1 when 'hard' then 5 else 3 end;
  heal:=least(100-h.hp,case new.effort when 'easy' then 1 when 'hard' then 3 else 2 end);
  select a.* into b from trail_battles a join trail_party p on p.battle=a.id where p.member=h.user_id and a.state='active' and a.ends>now() limit 1 for update of a;
  if found and b.hp>0 then
   hit:=least(b.hp,(case new.effort when 'easy' then 3 when 'hard' then 10 else 6 end)+case when h.equipped and h.durability>0 then h.blade else 0 end);
   update trail_party set damage=damage+hit where battle=b.id and member=h.user_id;
   update trail_battles set hp=hp-hit,state=case when hp=hit then 'cleared' else state end where id=b.id;
   if h.equipped then h.durability:=greatest(0,h.durability-1); end if;
  end if;
  h.completed:=h.completed+1;
  if h.quest_start is not null and h.completed-h.quest_start>=(case when h.blade=0 then 3 else 8 end) then
   h.blade:=least(2,h.blade+1); h.durability:=case when h.blade=1 then 12 else 18 end; h.quest_start:=null;
  end if;
  update trail_heroes set xp=xp+x,hp=hp+heal,gold=gold+g,completed=h.completed,blade=h.blade,durability=h.durability,quest_start=h.quest_start where user_id=h.user_id;
 end if;
 insert into trail_rewards(action_id,player,earned_day,xp,hp,gold,damage) values(new.id,h.user_id,d,x,heal,g,hit);
 return new;
end $$;
create trigger trail_completion after update of done on public.daily_actions for each row execute function public.trail_award();

create function public.trail_command(command text, args jsonb default '{}') returns jsonb language plpgsql security definer set search_path=public,pg_temp as $$
declare u uuid:=auth.uid(); h trail_heroes; b trail_battles; room_id uuid; people integer; today date; z text; habit trail_habits; d date; loss integer; open_battle uuid;
begin
 if u is null then raise exception 'Sign in required'; end if;
 z:=coalesce(args->>'timezone','UTC');
 if not exists(select 1 from pg_timezone_names where name=z) then raise exception 'Unknown timezone'; end if;
 insert into trail_heroes(user_id,tz) values(u,z) on conflict do nothing;
 select * into h from trail_heroes where user_id=u for update;
 today:=(now() at time zone h.tz)::date;
 select a.id into open_battle from trail_battles a join trail_party p on p.battle=a.id where p.member=u and a.ends>now() and a.state in ('recruiting','active') limit 1;
 case command
 when 'state' then null;
 when 'quest' then
  if h.blade>=2 or h.quest_start is not null then raise exception 'Quest unavailable'; end if;
  update trail_heroes set quest_start=completed where user_id=u;
 when 'repair' then
  if h.blade=0 or h.gold<4 or h.durability>=(case when h.blade=1 then 12 else 18 end) then raise exception 'Repair unavailable'; end if;
  update trail_heroes set gold=gold-4,durability=case when blade=1 then 12 else 18 end where user_id=u;
 when 'equip' then update trail_heroes set equipped=(args->>'enabled')::boolean where user_id=u;
 when 'settings' then
  update trail_heroes set palette=coalesce(args->>'palette',palette),damage_from=case when args ? 'damage' then case when (args->>'damage')::boolean then now() else null end else damage_from end where user_id=u;
 when 'skip' then update daily_actions set skipped=true where id=(args->>'id')::uuid and user_id=u and not done;
 when 'rename' then
  if length(trim(args->>'title')) not between 1 and 120 then raise exception 'Title must be 1–120 characters'; end if;
  update daily_actions set title=trim(args->>'title') where id=(args->>'id')::uuid and user_id=u and not done;
 when 'habit' then
  insert into trail_habits(player,title,effort,kind,weekdays,next_date) values(u,args->>'title',args->>'effort',args->>'kind',(args->>'weekdays')::integer,today);
 when 'archive' then update trail_habits set enabled=false where player=u and id=(args->>'id')::uuid;
 when 'create' then
  if open_battle is not null then raise exception 'Finish or leave your current expedition'; end if;
  room_id:=(args->>'room')::uuid;
  if room_id is not null and not exists(select from study_members where user_id=u and group_id=room_id) then raise exception 'Join the circle first'; end if;
  insert into trail_battles(host,room,state) values(u,room_id,case when room_id is null then 'active' else 'recruiting' end) returning * into b;
  insert into trail_party values(b.id,u,0);
 when 'join','start','leave' then
  select * into strict b from trail_battles where id=(args->>'id')::uuid and ends>now() and state in ('recruiting','active') for update;
  if command='leave' then
   if not exists(select from trail_party where member=u and battle=b.id) then raise exception 'Not enrolled'; end if;
   delete from trail_party where member=u and battle=b.id;
   if (b.state='recruiting' and b.host=u) or not exists(select from trail_party where battle=b.id) then update trail_battles set state='expired' where id=b.id; end if;
  else
   if not exists(select from study_members where user_id=u and group_id=b.room) or b.state<>'recruiting' then raise exception 'Recruitment closed'; end if;
   select count(*) into people from trail_party where battle=b.id;
   if command='join' then
    if open_battle is not null or people>=5 then raise exception 'Cannot join this expedition'; end if;
    insert into trail_party values(b.id,u,0);
   else
    if b.host<>u or people<2 then raise exception 'Host needs at least two members'; end if;
    update trail_battles set state='active',hp=60*people,maximum=60*people,ends=now()+interval '7 days' where id=b.id;
   end if;
  end if;
 else raise exception 'Unknown action';
 end case;
 select * into h from trail_heroes where user_id=u;
 for habit in select * from trail_habits where player=u and enabled and next_date<=today loop
  d:=habit.next_date;
  -- Materialize today's commitment. Absences never generate punitive backlogs.
  if (habit.weekdays & (1 << extract(dow from today)::int))<>0 then
   insert into daily_actions(user_id,title,effort,kind,planned_for,habit_id) values(u,habit.title,habit.effort,habit.kind,today,habit.id) on conflict do nothing;
  end if;
  update trail_habits set next_date=today+1 where id=habit.id;
 end loop;
 if h.damage_from is not null then
  for habit in select t.* from trail_habits t join daily_actions a on a.habit_id=t.id
    where t.player=u and t.enabled and a.planned_for=today-1 and not a.done and not a.skipped
    and a.created_at>=h.damage_from and now()>=((today+time '02:00') at time zone h.tz)
    and not exists(select from trail_misses m where m.habit=t.id and m.day=today-1) loop
   select least(2,h.hp-1,6-coalesce(sum(m.loss),0)) into loss from trail_misses m where player=u and day=today-1;
   insert into trail_misses values(u,habit.id,today-1,loss); h.hp:=h.hp-loss;
   update trail_heroes set hp=h.hp where user_id=u;
  end loop;
 end if;
 return jsonb_build_object('hero',to_jsonb(h)-'user_id','clears',(select count(*) from trail_battles a join trail_party p on p.battle=a.id where a.state='cleared' and p.member=u and p.damage>0),
 'habits',coalesce((select jsonb_agg(jsonb_build_object('id',id,'title',title,'weekdays',weekdays)) from trail_habits where player=u and enabled),'[]'),
 'battles',coalesce((select jsonb_agg(jsonb_build_object('id',a.id,'state',a.state,'hp',hp,'maximum',maximum,'name',coalesce(g.name,'Solo expedition'),'host',host=u,'enrolled',exists(select from trail_party where battle=a.id and member=u),'members',(select count(*) from trail_party where battle=a.id),'myDamage',coalesce((select damage from trail_party where battle=a.id and member=u),0))) from trail_battles a left join study_groups g on g.id=a.room where a.ends>now() and a.state in ('recruiting','active') and (exists(select from trail_party where battle=a.id and member=u) or exists(select from study_members where group_id=a.room and user_id=u))),'[]'),
 'receipt',(select to_jsonb(r)-'player' from trail_rewards r where player=u order by awarded_at desc limit 1));
end $$;
revoke all on function public.trail_award(),public.trail_command(text,jsonb) from public,anon,authenticated;
grant execute on function public.trail_command(text,jsonb) to authenticated;
commit;