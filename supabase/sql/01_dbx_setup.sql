-- =====================================================================
-- Digital Business X - Setup de base de datos
-- Pegar completo en Supabase > SQL Editor > Run
-- =====================================================================

-- ---------- 1. ROLES ----------
create table if not exists public.user_roles (
  user_id uuid not null references auth.users(id) on delete cascade,
  role text not null check (role in ('admin','editor')),
  created_at timestamptz not null default now(),
  primary key (user_id)
);
alter table public.user_roles enable row level security;

-- Función security definer: evita recursión en las políticas
create or replace function public.has_role(_user_id uuid, _role text)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1 from public.user_roles
    where user_id = _user_id and role = _role
  );
$$;

revoke all on function public.has_role(uuid, text) from public, anon;
grant execute on function public.has_role(uuid, text) to authenticated;

-- Todo usuario nuevo entra como 'editor'; el email dueño entra como 'admin'
create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  insert into public.user_roles (user_id, role)
  values (
    new.id,
    case when lower(new.email) = 'consultasoptidf@gmail.com' then 'admin' else 'editor' end
  )
  on conflict (user_id) do nothing;
  return new;
end;
$$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

-- El usuario que ya creaste: asignarle admin ahora
insert into public.user_roles (user_id, role)
select id, 'admin' from auth.users
where lower(email) = 'consultasoptidf@gmail.com'
on conflict (user_id) do update set role = 'admin';

-- Políticas de user_roles
drop policy if exists "roles: ver propio o admin" on public.user_roles;
create policy "roles: ver propio o admin" on public.user_roles
  for select to authenticated
  using (user_id = auth.uid() or public.has_role(auth.uid(), 'admin'));

drop policy if exists "roles: admin gestiona" on public.user_roles;
create policy "roles: admin gestiona" on public.user_roles
  for all to authenticated
  using (public.has_role(auth.uid(), 'admin'))
  with check (public.has_role(auth.uid(), 'admin'));

-- ---------- 2. LOCALES ----------
create table if not exists public.locales (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null default auth.uid() references auth.users(id),
  nombre text not null check (char_length(nombre) between 1 and 120),
  slug text not null unique
    check (slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$' and char_length(slug) between 2 and 60)
    check (slug not in ('admin','login','api','assets','static')),
  modulo smallint not null default 2 check (modulo in (1,2)),
  logo_url text,
  review_url text,
  place_id text,
  instagram text,
  whatsapp text,
  whatsapp_msg text,
  facebook text,
  tiktok text,
  web text,
  telefono text,
  maps_url text,
  horarios text,
  mensaje_bienvenida text not null default '¿Cómo la pasaste en {local}?',
  botones_extra jsonb not null default '[]'::jsonb
    check (jsonb_typeof(botones_extra) = 'array' and jsonb_array_length(botones_extra) <= 5),
  diseno text not null default 'oscuro-elegante',
  config_visual jsonb not null default '{}'::jsonb,
  activo boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists locales_owner_idx on public.locales(owner_id);
alter table public.locales enable row level security;

create or replace function public.set_updated_at()
returns trigger language plpgsql as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

drop trigger if exists locales_updated_at on public.locales;
create trigger locales_updated_at
  before update on public.locales
  for each row execute function public.set_updated_at();

-- Lectura pública: solo locales activos
drop policy if exists "locales: publico ve activos" on public.locales;
create policy "locales: publico ve activos" on public.locales
  for select to anon
  using (activo = true);

-- Usuarios logueados: activos, los propios, o todos si es admin
drop policy if exists "locales: logueado ve" on public.locales;
create policy "locales: logueado ve" on public.locales
  for select to authenticated
  using (activo = true or owner_id = auth.uid() or public.has_role(auth.uid(), 'admin'));

drop policy if exists "locales: crear" on public.locales;
create policy "locales: crear" on public.locales
  for insert to authenticated
  with check (owner_id = auth.uid() or public.has_role(auth.uid(), 'admin'));

drop policy if exists "locales: editar propio o admin" on public.locales;
create policy "locales: editar propio o admin" on public.locales
  for update to authenticated
  using (owner_id = auth.uid() or public.has_role(auth.uid(), 'admin'))
  with check (owner_id = auth.uid() or public.has_role(auth.uid(), 'admin'));

drop policy if exists "locales: borrar propio o admin" on public.locales;
create policy "locales: borrar propio o admin" on public.locales
  for delete to authenticated
  using (owner_id = auth.uid() or public.has_role(auth.uid(), 'admin'));

-- ---------- 3. ESCANEOS ----------
create table if not exists public.escaneos (
  id bigint generated always as identity primary key,
  local_id uuid not null references public.locales(id) on delete cascade,
  created_at timestamptz not null default now(),
  user_agent text check (user_agent is null or char_length(user_agent) <= 200)
);
create index if not exists escaneos_local_fecha_idx on public.escaneos(local_id, created_at desc);
alter table public.escaneos enable row level security;

-- Cualquiera puede registrar un escaneo, solo de un local activo
drop policy if exists "escaneos: registrar publico" on public.escaneos;
create policy "escaneos: registrar publico" on public.escaneos
  for insert to anon, authenticated
  with check (exists (select 1 from public.locales l where l.id = local_id and l.activo = true));

-- Ver: solo dueño del local o admin
drop policy if exists "escaneos: ver dueño o admin" on public.escaneos;
create policy "escaneos: ver dueño o admin" on public.escaneos
  for select to authenticated
  using (
    public.has_role(auth.uid(), 'admin')
    or exists (select 1 from public.locales l where l.id = local_id and l.owner_id = auth.uid())
  );

-- ---------- 4. VISTAS Y ESTADÍSTICAS ----------
-- Locales con total de escaneos (respeta RLS del usuario que consulta)
create or replace view public.locales_con_stats
with (security_invoker = true) as
select l.*, coalesce(e.total, 0)::int as escaneos_total
from public.locales l
left join (
  select local_id, count(*) as total from public.escaneos group by local_id
) e on e.local_id = l.id;

grant select on public.locales_con_stats to authenticated;

-- Escaneos por día (últimos 30 días). local_id null = todos los visibles para el usuario
create or replace function public.stats_escaneos(_local_id uuid default null)
returns table (fecha date, cantidad int)
language sql
stable
security invoker
set search_path = public
as $$
  select d::date as fecha, coalesce(count(e.id), 0)::int as cantidad
  from generate_series(current_date - 29, current_date, interval '1 day') d
  left join public.escaneos e
    on e.created_at::date = d::date
   and (_local_id is null or e.local_id = _local_id)
  group by d
  order by d;
$$;

grant execute on function public.stats_escaneos(uuid) to authenticated;

-- Lista del equipo (solo admin). Lee auth.users, por eso es security definer.
create or replace function public.listar_equipo()
returns table (id uuid, email text, role text, created_at timestamptz)
language plpgsql
stable
security definer
set search_path = public, auth
as $$
begin
  if not public.has_role(auth.uid(), 'admin') then
    raise exception 'No autorizado';
  end if;
  return query
    select u.id, u.email::text, r.role, u.created_at
    from auth.users u
    join public.user_roles r on r.user_id = u.id
    order by u.created_at;
end;
$$;

revoke all on function public.listar_equipo() from public, anon;
grant execute on function public.listar_equipo() to authenticated;

-- ---------- 5. STORAGE (logos y fondos) ----------
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'logos', 'logos', true, 2097152,
  array['image/png','image/jpeg','image/webp','image/svg+xml']
)
on conflict (id) do update
  set public = true,
      file_size_limit = 2097152,
      allowed_mime_types = array['image/png','image/jpeg','image/webp','image/svg+xml'];

-- Lectura pública
drop policy if exists "logos: lectura publica" on storage.objects;
create policy "logos: lectura publica" on storage.objects
  for select to anon, authenticated
  using (bucket_id = 'logos');

-- Subir: solo dentro de la carpeta del propio usuario (<user_id>/archivo.png)
drop policy if exists "logos: subir propio" on storage.objects;
create policy "logos: subir propio" on storage.objects
  for insert to authenticated
  with check (
    bucket_id = 'logos'
    and (storage.foldername(name))[1] = auth.uid()::text
  );

drop policy if exists "logos: editar propio" on storage.objects;
create policy "logos: editar propio" on storage.objects
  for update to authenticated
  using (
    bucket_id = 'logos'
    and ((storage.foldername(name))[1] = auth.uid()::text or public.has_role(auth.uid(), 'admin'))
  );

drop policy if exists "logos: borrar propio" on storage.objects;
create policy "logos: borrar propio" on storage.objects
  for delete to authenticated
  using (
    bucket_id = 'logos'
    and ((storage.foldername(name))[1] = auth.uid()::text or public.has_role(auth.uid(), 'admin'))
  );

-- =====================================================================
-- Listo. Después de correrlo, verificá en Authentication > Policies
-- que locales, escaneos y user_roles muestren RLS activado.
-- =====================================================================
