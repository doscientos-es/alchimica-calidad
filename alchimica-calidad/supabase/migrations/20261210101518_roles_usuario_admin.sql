-- Solo dos roles:
--   admin   : todo, incluido borrar registros y gestionar trabajadores
--   usuario : leer, crear y editar registros

update public.profiles set rol = 'usuario' where rol not in ('admin', 'usuario');

alter table public.profiles drop constraint if exists profiles_rol_check;
alter table public.profiles alter column rol set default 'usuario';
alter table public.profiles add constraint profiles_rol_check check (rol in ('admin', 'usuario'));

create or replace function private.puede_editar()
returns boolean
language sql
stable
set search_path = ''
as $$ select coalesce(private.rol_actual() in ('admin', 'usuario'), false) $$;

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
        case when lower(new.email) = 'alonsorojalssergio@fpllefia.com' then 'admin' else 'usuario' end
    )
    on conflict (id) do nothing;
    return new;
end;
$$;
revoke all on function private.crear_perfil() from public, anon, authenticated;
