-- ESTADO: PENDIENTE DE APLICAR en producción (se probó el diseño, falta ejecutarlo en Neon).
-- Auditoría confiable: quién crea o modifica lo decide la base de datos, no el navegador.
-- Además deja un registro (sin datos clínicos) de cada alta, cambio y borrado de valoraciones
-- y de cada cambio en la lista de personal autorizado.

create table if not exists public.auditoria (
  id          bigint generated always as identity primary key,
  fecha       timestamptz not null default now(),
  usuario     text,
  tabla       text not null,
  accion      text not null,
  registro    text
);
alter table public.auditoria enable row level security;
drop policy if exists "Administradores ven la auditoria" on public.auditoria;
create policy "Administradores ven la auditoria" on public.auditoria for select to authenticated using (public.is_admin());
revoke all on public.auditoria from authenticated;  -- (en esta base no existe el rol "anon")
grant select on public.auditoria to authenticated;

-- Sella creado_por / modificado_por / user_id con la persona que tiene la sesión
create or replace function public.reportes_sellar() returns trigger
language plpgsql set search_path = '' as $$
declare quien text := public.mi_email();
begin
  if tg_op = 'INSERT' then
    new.creado_por := coalesce(quien, new.creado_por);
    begin new.user_id := coalesce(nullif(auth.user_id(), '')::uuid, new.user_id); exception when others then null; end;
  else
    -- Al editar no cambia quién creó la valoración
    new.creado_por := old.creado_por;
    new.user_id := old.user_id;
  end if;
  new.modificado_por := coalesce(quien, new.modificado_por);
  new.fecha_modificacion := now();
  return new;
end $$;

drop trigger if exists reportes_sellar on public.reportes;
create trigger reportes_sellar before insert or update on public.reportes
  for each row execute function public.reportes_sellar();

-- Registro de auditoría (corre con permisos propios para que nadie pueda saltárselo ni borrarlo)
create or replace function public.auditar() returns trigger
language plpgsql security definer set search_path = '' as $$
declare ident text;
begin
  if tg_table_name = 'allowed_users' then
    ident := case when tg_op = 'DELETE' then old.email else new.email end;
  else
    ident := (case when tg_op = 'DELETE' then old.id else new.id end)::text;
  end if;
  insert into public.auditoria (usuario, tabla, accion, registro)
  values (public.mi_email(), tg_table_name, tg_op, ident);
  return null;
end $$;

drop trigger if exists reportes_auditar on public.reportes;
create trigger reportes_auditar after insert or update or delete on public.reportes
  for each row execute function public.auditar();
drop trigger if exists allowed_users_auditar on public.allowed_users;
create trigger allowed_users_auditar after insert or update or delete on public.allowed_users
  for each row execute function public.auditar();
