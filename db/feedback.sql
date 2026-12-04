-- Run in a dedicated Supabase development project first. No anonymous table grants.
create table if not exists public.feedback (
 id uuid primary key default gen_random_uuid(), created_at timestamptz not null default now(),
 category text not null check(category in ('기능 제안','이용 불편','데이터 오류','기타 의견')),
 message text not null check(char_length(message) between 1 and 1000),
 source text not null check(source in ('auto','manual')),
 clicks integer not null check(clicks between 0 and 1000000), device text not null check(device in ('mobile','desktop')),
 status text not null default '미확인' check(status in ('미확인','검토 중','처리 완료')),
 note text not null default '' check(char_length(note)<=1000)
);
create index if not exists feedback_created_idx on public.feedback(created_at desc,id desc);
alter table public.feedback enable row level security;
revoke all on public.feedback from anon,authenticated;
grant select,insert,update on public.feedback to service_role;
create table if not exists public.feedback_limits (key text primary key,window_start timestamptz not null,n integer not null);
alter table public.feedback_limits enable row level security;
revoke all on public.feedback_limits from anon,authenticated;
grant select,insert,update,delete on public.feedback_limits to service_role;
create or replace function public.feedback_take_limit(p_key text,p_max integer,p_seconds integer) returns boolean language plpgsql security invoker set search_path=public as $$
declare hits integer; now_at timestamptz:=clock_timestamp();
begin
 insert into public.feedback_limits as l(key,window_start,n) values(p_key,now_at,1)
 on conflict(key) do update set
 n=case when l.window_start+make_interval(secs=>p_seconds)<=now_at then 1 else least(l.n+1,1000000) end,
 window_start=case when l.window_start+make_interval(secs=>p_seconds)<=now_at then now_at else l.window_start end
 returning n into hits;
 return hits<=p_max;
end;$$;
revoke all on function public.feedback_take_limit(text,integer,integer) from public,anon,authenticated;
grant execute on function public.feedback_take_limit(text,integer,integer) to service_role;
-- Schedule periodic cleanup of expired feedback_limits rows in production.
