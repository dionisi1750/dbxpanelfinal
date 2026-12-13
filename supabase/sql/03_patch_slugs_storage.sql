-- Parche ya aplicado en tu proyecto (se deja acá como documentación).
alter table public.locales drop constraint if exists locales_slug_reservado_q;
alter table public.locales
  add constraint locales_slug_reservado_q check (slug not in ('q','qr','activar','recuperar'));

create or replace function public.slug_disponible(_slug text, _exclude uuid default null)
returns boolean language sql stable security definer set search_path = public as $$
  select _slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$'
     and char_length(_slug) between 2 and 60
     and _slug not in ('admin','login','api','assets','static','q','qr','activar','recuperar')
     and not exists (select 1 from public.locales where slug = _slug and (_exclude is null or id <> _exclude));
$$;

create or replace function public.qr_slug_disponible(_slug text, _exclude uuid default null)
returns boolean language sql stable security definer set search_path = public as $$
  select _slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$'
     and char_length(_slug) between 2 and 60
     and not exists (select 1 from public.qr_dinamicos where slug = _slug and (_exclude is null or id <> _exclude));
$$;

revoke all on function public.slug_disponible(text, uuid) from public, anon;
revoke all on function public.qr_slug_disponible(text, uuid) from public, anon;
grant execute on function public.slug_disponible(text, uuid) to authenticated;
grant execute on function public.qr_slug_disponible(text, uuid) to authenticated;

update storage.buckets
set file_size_limit = 10485760,
    allowed_mime_types = array['image/png','image/jpeg','image/webp','image/gif','image/svg+xml','application/pdf']
where id = 'logos';
