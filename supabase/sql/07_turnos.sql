-- ============================================================
-- DBX · 07 · Agenda de turnos para las mini páginas
-- Supabase > SQL Editor > Run. Se puede ejecutar más de una vez.
-- Todo el acceso pasa por funciones (RPC); las tablas quedan cerradas.
-- ============================================================

create table if not exists public.turnos_config (
  local_id   uuid primary key references public.locales(id) on delete cascade,
  config     jsonb not null default '{}'::jsonb,
  updated_at timestamptz not null default now()
);

create table if not exists public.turnos (
  id           uuid primary key default gen_random_uuid(),
  local_id     uuid not null references public.locales(id) on delete cascade,
  fecha        date not null,
  hora         time,                       -- null en agendas "por día" (ej. repostería)
  duracion_min integer not null default 30,
  servicio     text,
  nombre       text not null,
  whatsapp     text not null,
  personas     integer,
  notas        text,
  extra        jsonb not null default '{}'::jsonb,
  estado       text not null default 'pendiente'
               check (estado in ('pendiente','confirmado','cancelado','completado')),
  created_at   timestamptz not null default now(),
  updated_at   timestamptz not null default now()
);
create index if not exists turnos_local_fecha_idx on public.turnos (local_id, fecha);
create index if not exists turnos_local_estado_idx on public.turnos (local_id, estado);

alter table public.turnos_config enable row level security;
alter table public.turnos enable row level security;
revoke all on public.turnos_config from anon, authenticated;
revoke all on public.turnos from anon, authenticated;

-- ¿Puede gestionar la agenda de este local? (admin, dueño del registro o cliente aprobado)
create or replace function public.puede_gestionar_local(_local_id uuid)
returns boolean
language sql stable security definer set search_path = public
as $$
  select auth.uid() is not null and (
    public.has_role(auth.uid(), 'admin')
    or exists (select 1 from public.locales l where l.id = _local_id and l.owner_id = auth.uid())
    or public.tiene_acceso(_local_id)
  );
$$;

-- ---------- Configuración ----------
create or replace function public.turnos_config_publica(_slug text)
returns jsonb
language sql stable security definer set search_path = public
as $$
  select case when coalesce(c.config->>'modo','off') = 'off' then null else c.config end
  from public.locales l
  left join public.turnos_config c on c.local_id = l.id
  where l.slug = _slug and l.activo = true
  limit 1;
$$;

create or replace function public.turnos_config_obtener(_local_id uuid)
returns jsonb
language plpgsql stable security definer set search_path = public
as $$
begin
  if not public.puede_gestionar_local(_local_id) then
    raise exception 'No tenés acceso a este local.' using errcode = '42501';
  end if;
  return (select config from public.turnos_config where local_id = _local_id);
end;
$$;

create or replace function public.turnos_config_guardar(_local_id uuid, _config jsonb)
returns void
language plpgsql security definer set search_path = public
as $$
declare v_nombre text;
begin
  if not public.puede_gestionar_local(_local_id) then
    raise exception 'No tenés acceso a este local.' using errcode = '42501';
  end if;
  if _config is null or jsonb_typeof(_config) <> 'object' then raise exception 'Configuración inválida.'; end if;
  if length(_config::text) > 30000 then raise exception 'La configuración es demasiado grande.'; end if;
  if coalesce(_config->>'modo','off') not in ('off','whatsapp','agenda') then raise exception 'Modo de turnos inválido.'; end if;
  insert into public.turnos_config (local_id, config, updated_at)
  values (_local_id, _config, now())
  on conflict (local_id) do update set config = excluded.config, updated_at = now();
  select nombre into v_nombre from public.locales where id = _local_id;
  begin
    insert into public.auditoria (user_id, email, local_id, local_nombre, accion, detalle)
    values (auth.uid(), (select email from auth.users where id = auth.uid()), _local_id, v_nombre,
            'turnos_config', jsonb_build_object('modo', _config->>'modo', 'tipo', _config->>'tipo'));
  exception when others then null;  -- el registro de actividad nunca debe impedir guardar
  end;
end;
$$;

-- ---------- Público: lugares ocupados y alta de turnos ----------
create or replace function public.turnos_ocupados(_slug text, _desde date, _hasta date)
returns table (fecha date, hora time, duracion_min integer)
language sql stable security definer set search_path = public
as $$
  select t.fecha, t.hora, t.duracion_min
  from public.turnos t
  join public.locales l on l.id = t.local_id
  where l.slug = _slug and l.activo = true
    and t.estado in ('pendiente','confirmado')
    and t.fecha between _desde and least(_hasta, _desde + 120);
$$;

create or replace function public.turnos_crear(_slug text, _datos jsonb)
returns jsonb
language plpgsql security definer set search_path = public
as $$
declare
  v_local_id uuid; v_cfg jsonb; v_hoy date; v_ahora timestamp;
  v_fecha date; v_hora time; v_dur int; v_serv jsonb; v_serv_id text;
  v_nombre text; v_wa text; v_notas text; v_extra jsonb; v_personas int;
  v_cupo int; v_interv int; v_modo text; v_win jsonb; v_ok boolean := false;
  v_count int; v_estado text; v_id uuid; v_anticip int; v_max int; w jsonb;
begin
  select l.id into v_local_id from public.locales l where l.slug = _slug and l.activo = true;
  if v_local_id is null then raise exception 'Este local no existe.'; end if;
  select c.config into v_cfg from public.turnos_config c where c.local_id = v_local_id;
  if v_cfg is null or coalesce(v_cfg->>'modo','off') <> 'agenda' then
    raise exception 'Este local no recibe turnos online.';
  end if;

  v_ahora := now() at time zone 'America/Argentina/Buenos_Aires';
  v_hoy := v_ahora::date;

  begin v_fecha := (_datos->>'fecha')::date; exception when others then raise exception 'Elegí una fecha válida.'; end;
  v_nombre := btrim(coalesce(_datos->>'nombre',''));
  if char_length(v_nombre) < 2 or char_length(v_nombre) > 80 then raise exception 'Escribí tu nombre.'; end if;
  v_wa := regexp_replace(coalesce(_datos->>'whatsapp',''), '\D', '', 'g');
  if char_length(v_wa) < 8 or char_length(v_wa) > 15 then raise exception 'Ingresá un WhatsApp válido, con código de área.'; end if;
  v_notas := left(btrim(coalesce(_datos->>'notas','')), 500);
  v_extra := case when jsonb_typeof(_datos->'extra') = 'object' then _datos->'extra' else '{}'::jsonb end;
  if length(v_extra::text) > 4000 then raise exception 'Las respuestas son demasiado largas.'; end if;

  v_serv_id := _datos->>'servicio_id';
  select s into v_serv from jsonb_array_elements(coalesce(v_cfg->'servicios','[]'::jsonb)) s
   where s->>'id' = v_serv_id limit 1;
  if jsonb_array_length(coalesce(v_cfg->'servicios','[]'::jsonb)) > 0 and v_serv is null then
    raise exception 'Elegí un servicio.';
  end if;

  v_dur    := greatest(5, coalesce((v_serv->>'duracion_min')::int, (v_cfg->>'duracion_min')::int, 30));
  v_cupo   := greatest(1, coalesce((v_cfg->>'cupo')::int, 1));
  v_interv := greatest(5, coalesce((v_cfg->>'intervalo_min')::int, 30));
  v_modo   := coalesce(v_cfg->>'modo_hora','hora');
  v_anticip := greatest(0, coalesce((v_cfg->>'anticipacion_horas')::int, 0));
  v_max    := least(120, greatest(1, coalesce((v_cfg->>'max_dias')::int, 30)));

  if coalesce((v_cfg->>'pedir_personas')::boolean, false) then
    v_personas := nullif(_datos->>'personas','')::int;
    if v_personas is null or v_personas < 1 or v_personas > coalesce((v_cfg->>'max_personas')::int, 20) then
      raise exception 'Indicá la cantidad de personas.';
    end if;
  end if;

  if v_fecha < v_hoy then raise exception 'Esa fecha ya pasó.'; end if;
  if v_fecha > v_hoy + v_max then raise exception 'Todavía no se pueden pedir turnos para esa fecha.'; end if;
  if coalesce(v_cfg->'bloqueos','[]'::jsonb) ? to_char(v_fecha,'YYYY-MM-DD') then
    raise exception 'Ese día no se atiende.';
  end if;
  v_win := coalesce(v_cfg->'semana'->(extract(dow from v_fecha)::int)::text, '[]'::jsonb);
  if jsonb_array_length(v_win) = 0 then raise exception 'Ese día no se atiende.'; end if;

  perform pg_advisory_xact_lock(hashtext(v_local_id::text || v_fecha::text));

  if v_modo = 'dia' then
    if v_fecha < ((v_ahora + make_interval(hours => v_anticip))::date) then
      raise exception 'Necesitamos más anticipación para esa fecha.';
    end if;
    select count(*) into v_count from public.turnos t
     where t.local_id = v_local_id and t.fecha = v_fecha and t.estado in ('pendiente','confirmado');
    if v_count >= v_cupo then raise exception 'Ese día ya no tiene lugar. Elegí otra fecha.'; end if;
    v_hora := null;
  else
    begin v_hora := (_datos->>'hora')::time; exception when others then raise exception 'Elegí un horario.'; end;
    if v_hora is null then raise exception 'Elegí un horario.'; end if;
    if (v_fecha + v_hora) < (v_ahora + make_interval(hours => v_anticip)) then
      raise exception 'Ese horario ya no está disponible.';
    end if;
    for w in select * from jsonb_array_elements(v_win) loop
      if (w->>'desde')::time <= v_hora
         and v_hora + make_interval(mins => v_dur) <= (w->>'hasta')::time
         and (extract(epoch from (v_hora - (w->>'desde')::time)) / 60)::int % v_interv = 0 then
        v_ok := true;
      end if;
    end loop;
    if not v_ok then raise exception 'Ese horario no está disponible.'; end if;
    select count(*) into v_count from public.turnos t
     where t.local_id = v_local_id and t.fecha = v_fecha and t.hora is not null
       and t.estado in ('pendiente','confirmado')
       and t.hora < v_hora + make_interval(mins => v_dur)
       and t.hora + make_interval(mins => t.duracion_min) > v_hora;
    if v_count >= v_cupo then raise exception 'Ese horario ya fue tomado. Elegí otro.'; end if;
  end if;

  select count(*) into v_count from public.turnos t
   where t.local_id = v_local_id and t.whatsapp = v_wa and t.fecha >= v_hoy and t.estado in ('pendiente','confirmado');
  if v_count >= 3 then raise exception 'Ya tenés 3 turnos pendientes en este local.'; end if;

  v_estado := case when coalesce(v_cfg->>'confirmacion','manual') = 'auto' then 'confirmado' else 'pendiente' end;
  insert into public.turnos (local_id, fecha, hora, duracion_min, servicio, nombre, whatsapp, personas, notas, extra, estado)
  values (v_local_id, v_fecha, v_hora, v_dur, v_serv->>'nombre', v_nombre, v_wa, v_personas, nullif(v_notas,''), v_extra, v_estado)
  returning id into v_id;

  return jsonb_build_object('id', v_id, 'estado', v_estado, 'fecha', v_fecha, 'hora', v_hora,
                            'servicio', v_serv->>'nombre', 'duracion_min', v_dur);
end;
$$;

-- ---------- Panel (admin / cliente) ----------
create or replace function public.turnos_listar(_local_id uuid, _desde date, _hasta date)
returns setof public.turnos
language plpgsql stable security definer set search_path = public
as $$
begin
  if not public.puede_gestionar_local(_local_id) then
    raise exception 'No tenés acceso a este local.' using errcode = '42501';
  end if;
  return query
    select * from public.turnos t
     where t.local_id = _local_id and t.fecha between _desde and least(_hasta, _desde + 400)
     order by t.fecha, t.hora nulls last, t.created_at;
end;
$$;

create or replace function public.turnos_resumen(_local_id uuid)
returns jsonb
language plpgsql stable security definer set search_path = public
as $$
declare v_hoy date := (now() at time zone 'America/Argentina/Buenos_Aires')::date;
begin
  if not public.puede_gestionar_local(_local_id) then
    raise exception 'No tenés acceso a este local.' using errcode = '42501';
  end if;
  return jsonb_build_object(
    'pendientes', (select count(*) from public.turnos where local_id = _local_id and estado = 'pendiente' and fecha >= v_hoy),
    'hoy',        (select count(*) from public.turnos where local_id = _local_id and estado in ('pendiente','confirmado') and fecha = v_hoy),
    'proximos',   (select count(*) from public.turnos where local_id = _local_id and estado in ('pendiente','confirmado') and fecha > v_hoy)
  );
end;
$$;

create or replace function public.turnos_cambiar_estado(_id uuid, _estado text)
returns void
language plpgsql security definer set search_path = public
as $$
declare v_local uuid;
begin
  if _estado not in ('pendiente','confirmado','cancelado','completado') then raise exception 'Estado inválido.'; end if;
  select local_id into v_local from public.turnos where id = _id;
  if v_local is null then raise exception 'Turno no encontrado.'; end if;
  if not public.puede_gestionar_local(v_local) then
    raise exception 'No tenés acceso a este local.' using errcode = '42501';
  end if;
  update public.turnos set estado = _estado, updated_at = now() where id = _id;
end;
$$;

-- ---------- Permisos ----------
revoke all on function public.puede_gestionar_local(uuid) from public;
revoke all on function public.turnos_config_obtener(uuid) from public;
revoke all on function public.turnos_config_guardar(uuid, jsonb) from public;
revoke all on function public.turnos_listar(uuid, date, date) from public;
revoke all on function public.turnos_resumen(uuid) from public;
revoke all on function public.turnos_cambiar_estado(uuid, text) from public;
revoke all on function public.turnos_config_publica(text) from public;
revoke all on function public.turnos_ocupados(text, date, date) from public;
revoke all on function public.turnos_crear(text, jsonb) from public;

grant execute on function public.turnos_config_publica(text) to anon, authenticated;
grant execute on function public.turnos_ocupados(text, date, date) to anon, authenticated;
grant execute on function public.turnos_crear(text, jsonb) to anon, authenticated;
grant execute on function public.puede_gestionar_local(uuid) to authenticated;
grant execute on function public.turnos_config_obtener(uuid) to authenticated;
grant execute on function public.turnos_config_guardar(uuid, jsonb) to authenticated;
grant execute on function public.turnos_listar(uuid, date, date) to authenticated;
grant execute on function public.turnos_resumen(uuid) to authenticated;
grant execute on function public.turnos_cambiar_estado(uuid, text) to authenticated;
