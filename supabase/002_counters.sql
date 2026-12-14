-- TesorerIA · contadores atómicos (límite por IP y tope diario de Claude).
-- Correr una vez en el SQL Editor de Supabase, después de schema.sql.

create table if not exists public.usage_counters (
  key        text primary key,
  count      bigint not null default 0,
  updated_at timestamptz not null default now()
);
alter table public.usage_counters enable row level security;

-- Suma `p_by` a la clave y devuelve el total nuevo, en una sola operación (sin carreras entre instancias).
create or replace function public.increment_counter(p_key text, p_by bigint default 1)
returns bigint
language sql
security definer
set search_path = public
as $$
  insert into public.usage_counters as c (key, count, updated_at)
  values (p_key, p_by, now())
  on conflict (key) do update set count = c.count + excluded.count, updated_at = now()
  returning c.count;
$$;

-- Solo la service role (el servidor de la app) puede llamarla.
revoke all on function public.increment_counter(text, bigint) from public, anon, authenticated;
grant execute on function public.increment_counter(text, bigint) to service_role;

notify pgrst, 'reload schema';
