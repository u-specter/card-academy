-- Демо платных игр для вошедших игроков: счётчик на сервере, а не в браузере.
-- Одна партия в день на игру (день — по UTC, как и в клиенте).
-- Вставить целиком в Dashboard → SQL Editor → Run. Запуск повторно безопасен.

create table if not exists public.demo_plays (
  user_id uuid not null references auth.users(id) on delete cascade,
  game    text not null,
  day     date not null,
  plays   int  not null default 0,
  primary key (user_id, game, day)
);

-- RLS без политик + отзыв прав: напрямую таблицу клиент не читает и не пишет,
-- только через функции ниже.
alter table public.demo_plays enable row level security;
revoke all on table public.demo_plays from anon, authenticated;

-- Засчитать демо-партию. Возвращает {"ok":true} если можно играть.
-- Премиум — всегда ok, счётчик не трогаем.
create or replace function public.claim_demo(p_game text)
returns json
language plpgsql
security definer
set search_path = public
as $$
declare
  uid     uuid := auth.uid();
  today   date := (now() at time zone 'utc')::date;
  is_prem boolean;
  n       int;
begin
  if uid is null then
    raise exception 'not authenticated' using errcode = '28000';
  end if;
  if p_game not in ('kozel', 'tysiacha', 'bura') then
    raise exception 'unknown game' using errcode = '22023';
  end if;

  select plan = 'premium' into is_prem from profiles where id = uid;
  if coalesce(is_prem, false) then
    return json_build_object('ok', true, 'premium', true);
  end if;

  insert into demo_plays (user_id, game, day, plays)
  values (uid, p_game, today, 1)
  on conflict (user_id, game, day)
    do update set plays = demo_plays.plays + 1
    where demo_plays.plays < 1          -- лимит: 1 партия в день
  returning plays into n;

  return json_build_object('ok', n is not null);
end;
$$;

-- Сколько демо сыграно сегодня: {"kozel":1,...} (для подписей на плитках хаба).
create or replace function public.demo_status()
returns json
language sql
stable
security definer
set search_path = public
as $$
  select coalesce(json_object_agg(game, plays), '{}'::json)
  from demo_plays
  where user_id = auth.uid()
    and day = (now() at time zone 'utc')::date;
$$;

revoke all on function public.claim_demo(text) from public, anon;
revoke all on function public.demo_status()    from public, anon;
grant execute on function public.claim_demo(text) to authenticated;
grant execute on function public.demo_status()    to authenticated;
