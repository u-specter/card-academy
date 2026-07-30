-- Тарифы: колонка plan ('free' | 'premium').
-- Менять её может только сервисная роль (биллинг/админ) — клиент с anon-ключом не может.

alter table public.profiles
  add column if not exists plan text not null default 'free'
  check (plan in ('free','premium'));

-- запрет подделки плана клиентом: колоночные права
revoke insert on table public.profiles from authenticated;
revoke update on table public.profiles from authenticated;
grant insert (id, data, updated_at) on table public.profiles to authenticated;
grant update (data, updated_at) on table public.profiles to authenticated;
