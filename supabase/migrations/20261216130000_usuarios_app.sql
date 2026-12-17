-- Lista de usuarios activos de la app (solo id y nombre visible), para elegir responsables.
-- profiles solo deja ver todos los perfiles al admin; esta función expone únicamente el nombre
-- a cualquier usuario con acceso a la app, sin roles ni otros datos.
create or replace function public.usuarios_app()
returns table (id uuid, nombre text)
language sql
stable
security definer
set search_path = ''
as $$
    select p.id, coalesce(nullif(btrim(p.nombre), ''), p.email, 'Usuario')
    from public.profiles p
    where p.activo and (select private.puede_leer())
    order by 2
$$;
revoke all on function public.usuarios_app() from public, anon;
grant execute on function public.usuarios_app() to authenticated;
