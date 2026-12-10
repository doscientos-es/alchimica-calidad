-- =====================================================================
-- Perfiles de usuario y roles
--   admin   : todo, incluido borrar y gestionar roles
--   calidad : leer, crear y editar
--   lectura : solo leer
-- =====================================================================

create schema if not exists private;
grant usage on schema private to authenticated;

-- Perfil por cada usuario de Supabase Auth
create table public.profiles (
    id          uuid primary key references auth.users (id) on delete cascade,
    email       text,
    nombre      text,
    rol         text not null default 'lectura' check (rol in ('admin', 'calidad', 'lectura')),
    activo      boolean not null default true,
    created_at  timestamptz not null default now(),
    updated_at  timestamptz not null default now()
);
comment on table public.profiles is 'Perfil y rol de cada usuario de la app de calidad.';

-- ---------- utilidades (esquema privado, no expuesto por la API) ----------

-- Mantiene updated_at al día
create or replace function private.set_updated_at()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
    new.updated_at := now();
    return new;
end;
$$;

-- Rol del usuario actual (null si no tiene perfil activo)
create or replace function private.rol_actual()
returns text
language sql
stable
security definer
set search_path = ''
as $$
    select p.rol
    from public.profiles p
    where p.id = (select auth.uid()) and p.activo
$$;

create or replace function private.puede_leer()
returns boolean
language sql
stable
set search_path = ''
as $$ select private.rol_actual() is not null $$;

create or replace function private.puede_editar()
returns boolean
language sql
stable
set search_path = ''
as $$ select coalesce(private.rol_actual() in ('admin', 'calidad'), false) $$;

create or replace function private.es_admin()
returns boolean
language sql
stable
set search_path = ''
as $$ select coalesce(private.rol_actual() = 'admin', false) $$;

revoke all on function private.rol_actual(), private.puede_leer(), private.puede_editar(), private.es_admin() from public, anon;
grant execute on function private.rol_actual(), private.puede_leer(), private.puede_editar(), private.es_admin() to authenticated;

-- Crea el perfil automáticamente al dar de alta un usuario en Auth.
-- La cuenta del responsable se crea directamente como admin.
create or replace function private.crear_perfil()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
    insert into public.profiles (id, email, nombre, rol)
    values (
        new.id,
        new.email,
        coalesce(new.raw_user_meta_data ->> 'full_name', new.raw_user_meta_data ->> 'name'),
        case when lower(new.email) = 'alonsorojalssergio@fpllefia.com' then 'admin' else 'lectura' end
    )
    on conflict (id) do nothing;
    return new;
end;
$$;
revoke all on function private.crear_perfil() from public, anon, authenticated;

create trigger on_auth_user_created
    after insert on auth.users
    for each row execute function private.crear_perfil();

create trigger profiles_updated_at
    before update on public.profiles
    for each row execute function private.set_updated_at();

-- Perfiles de usuarios que ya existieran antes de esta migración
insert into public.profiles (id, email, rol)
select u.id, u.email,
       case when lower(u.email) = 'alonsorojalssergio@fpllefia.com' then 'admin' else 'lectura' end
from auth.users u
on conflict (id) do nothing;

-- ---------- seguridad ----------
alter table public.profiles enable row level security;

create policy "Ver mi perfil o todos si soy admin"
    on public.profiles for select to authenticated
    using (id = (select auth.uid()) or (select private.es_admin()));

-- Solo un admin cambia roles (evita que alguien se suba el rol a sí mismo)
create policy "Admin edita perfiles"
    on public.profiles for update to authenticated
    using ((select private.es_admin()))
    with check ((select private.es_admin()));

create policy "Admin borra perfiles"
    on public.profiles for delete to authenticated
    using ((select private.es_admin()));
