-- =====================================================================
-- Digital Business X - Parte 2: QR dinámicos y plantillas de diseño
-- Correr DESPUÉS de dbx_setup.sql (Supabase > SQL Editor > Run)
-- =====================================================================

-- 'q' y 'qr' quedan reservados: /q/:slug es la ruta de los QR dinámicos
alter table public.locales drop constraint if exists locales_slug_reservado_q;
alter table public.locales
  add constraint locales_slug_reservado_q check (slug not in ('q','qr'));

-- ---------- 1. QR DINÁMICOS ----------
-- El QR (y el chip NFC) siempre apunta a  tudominio.com/q/<slug>.
-- El destino se cambia acá, sin reimprimir ni reprogramar nada.
create table if not exists public.qr_dinamicos (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null default auth.uid() references auth.users(id),
  nombre text not null check (char_length(nombre) between 1 and 120),
  slug text not null unique
    check (slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$' and char_length(slug) between 2 and 60),
  tipo text not null default 'url' check (tipo in ('url','local')),
  destino_url text check (destino_url is null or (destino_url ~* '^https?://' and char_length(destino_url) <= 2000)),
  local_id uuid references public.locales(id) on delete set null,
  estilo jsonb not null default '{}'::jsonb,
  activo boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (tipo <> 'url' or destino_url is not null)
);
create index if not exists qr_owner_idx on public.qr_dinamicos(owner_id);
alter table public.qr_dinamicos enable row level security;

drop trigger if exists qr_updated_at on public.qr_dinamicos;
create trigger qr_updated_at
  before update on public.qr_dinamicos
  for each row execute function public.set_updated_at();

drop policy if exists "qr: publico ve activos" on public.qr_dinamicos;
create policy "qr: publico ve activos" on public.qr_dinamicos
  for select to anon
  using (activo = true);

drop policy if exists "qr: logueado ve" on public.qr_dinamicos;
create policy "qr: logueado ve" on public.qr_dinamicos
  for select to authenticated
  using (activo = true or owner_id = auth.uid() or public.has_role(auth.uid(), 'admin'));

drop policy if exists "qr: crear" on public.qr_dinamicos;
create policy "qr: crear" on public.qr_dinamicos
  for insert to authenticated
  with check (owner_id = auth.uid() or public.has_role(auth.uid(), 'admin'));

drop policy if exists "qr: editar propio o admin" on public.qr_dinamicos;
create policy "qr: editar propio o admin" on public.qr_dinamicos
  for update to authenticated
  using (owner_id = auth.uid() or public.has_role(auth.uid(), 'admin'))
  with check (owner_id = auth.uid() or public.has_role(auth.uid(), 'admin'));

drop policy if exists "qr: borrar propio o admin" on public.qr_dinamicos;
create policy "qr: borrar propio o admin" on public.qr_dinamicos
  for delete to authenticated
  using (owner_id = auth.uid() or public.has_role(auth.uid(), 'admin'));

-- ---------- 2. ESCANEOS DE QR ----------
create table if not exists public.qr_escaneos (
  id bigint generated always as identity primary key,
  qr_id uuid not null references public.qr_dinamicos(id) on delete cascade,
  created_at timestamptz not null default now(),
  user_agent text check (user_agent is null or char_length(user_agent) <= 200)
);
create index if not exists qr_escaneos_idx on public.qr_escaneos(qr_id, created_at desc);
alter table public.qr_escaneos enable row level security;

drop policy if exists "qr_escaneos: registrar publico" on public.qr_escaneos;
create policy "qr_escaneos: registrar publico" on public.qr_escaneos
  for insert to anon, authenticated
  with check (exists (select 1 from public.qr_dinamicos q where q.id = qr_id and q.activo = true));

drop policy if exists "qr_escaneos: ver dueño o admin" on public.qr_escaneos;
create policy "qr_escaneos: ver dueño o admin" on public.qr_escaneos
  for select to authenticated
  using (
    public.has_role(auth.uid(), 'admin')
    or exists (select 1 from public.qr_dinamicos q where q.id = qr_id and q.owner_id = auth.uid())
  );

-- Vista con total de escaneos por QR
create or replace view public.qr_con_stats
with (security_invoker = true) as
select q.*, coalesce(e.total, 0)::int as escaneos_total
from public.qr_dinamicos q
left join (
  select qr_id, count(*) as total from public.qr_escaneos group by qr_id
) e on e.qr_id = q.id;

grant select on public.qr_con_stats to authenticated;

-- Escaneos por día de los últimos 30 días (null = todos los QR visibles)
create or replace function public.stats_qr(_qr_id uuid default null)
returns table (fecha date, cantidad int)
language sql
stable
security invoker
set search_path = public
as $$
  select d::date as fecha, coalesce(count(e.id), 0)::int as cantidad
  from generate_series(current_date - 29, current_date, interval '1 day') d
  left join public.qr_escaneos e
    on e.created_at::date = d::date
   and (_qr_id is null or e.qr_id = _qr_id)
  group by d
  order by d;
$$;

grant execute on function public.stats_qr(uuid) to authenticated;

-- ---------- 3. PLANTILLAS DE DISEÑO PROPIAS ("Mis diseños") ----------
create table if not exists public.plantillas_diseno (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null default auth.uid() references auth.users(id),
  nombre text not null check (char_length(nombre) between 1 and 80),
  config_visual jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);
create index if not exists plantillas_owner_idx on public.plantillas_diseno(owner_id);
alter table public.plantillas_diseno enable row level security;

drop policy if exists "plantillas: ver propias o admin" on public.plantillas_diseno;
create policy "plantillas: ver propias o admin" on public.plantillas_diseno
  for select to authenticated
  using (owner_id = auth.uid() or public.has_role(auth.uid(), 'admin'));

drop policy if exists "plantillas: crear" on public.plantillas_diseno;
create policy "plantillas: crear" on public.plantillas_diseno
  for insert to authenticated
  with check (owner_id = auth.uid());

drop policy if exists "plantillas: borrar propias o admin" on public.plantillas_diseno;
create policy "plantillas: borrar propias o admin" on public.plantillas_diseno
  for delete to authenticated
  using (owner_id = auth.uid() or public.has_role(auth.uid(), 'admin'));
