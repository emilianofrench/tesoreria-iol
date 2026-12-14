-- TesorerIA: persistencia en Supabase (reemplaza data/*.json y data/audit-log.jsonl en el deploy).
-- Correr una vez en el SQL Editor de Supabase.

-- Estado de la app: una fila por clave (onboarding, calendar, flow, flow-pending, plan, operations).
create table if not exists public.kv_store (
  key        text primary key,
  value      jsonb not null,
  updated_at timestamptz not null default now()
);

-- Registro de auditoría: cada propuesta, validación, envío y resultado.
create table if not exists public.audit_log (
  id    bigserial primary key,
  at    timestamptz not null,
  entry jsonb not null
);
create index if not exists audit_log_at_idx on public.audit_log (at desc);

-- La app usa la service role key desde el servidor. RLS activado y sin políticas:
-- la anon key pública no puede leer ni escribir.
alter table public.kv_store  enable row level security;
alter table public.audit_log enable row level security;

-- Que la API (PostgREST) vea las tablas nuevas sin esperar.
notify pgrst, 'reload schema';

-- Contadores (límite por IP, tope diario de Claude): ver supabase/002_counters.sql.
