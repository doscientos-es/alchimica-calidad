-- Proveedores como entidades: ficha con datos de contacto y recepciones vinculadas.

create table public.proveedores (
    id          uuid primary key default gen_random_uuid(),
    nombre      text not null check (trim(nombre) <> ''),
    referencia  text,
    contacto    text,
    telefono    text,
    email       text,
    direccion   text,
    created_by  uuid default auth.uid() references auth.users (id) on delete set null,
    created_at  timestamptz not null default now(),
    updated_at  timestamptz not null default now()
);
-- Un mismo nombre (sin distinguir mayúsculas) es un único proveedor
create unique index proveedores_nombre_idx on public.proveedores (lower(nombre));
create index proveedores_created_by_idx on public.proveedores (created_by);

create trigger proveedores_updated_at before update on public.proveedores
    for each row execute function private.set_updated_at();

alter table public.proveedores enable row level security;
create policy "Leer proveedores" on public.proveedores for select to authenticated using ((select private.puede_leer()));
create policy "Crear proveedores" on public.proveedores for insert to authenticated with check ((select private.puede_editar()));
create policy "Editar proveedores" on public.proveedores for update to authenticated using ((select private.puede_editar())) with check ((select private.puede_editar()));
create policy "Borrar proveedores" on public.proveedores for delete to authenticated using ((select private.es_admin()));

-- Los proveedores que ya había, sacados de las recepciones (el nombre más reciente de cada uno)
insert into public.proveedores (nombre, created_by)
select distinct on (lower(trim(proveedor))) trim(proveedor), created_by
from public.evaluaciones_proveedor
where trim(proveedor) <> ''
order by lower(trim(proveedor)), created_at desc;

alter table public.evaluaciones_proveedor add column proveedor_id uuid references public.proveedores (id) on delete restrict;
alter table public.evaluaciones_proveedor disable trigger evaluaciones_proveedor_updated_at;
update public.evaluaciones_proveedor e set proveedor_id = p.id
from public.proveedores p where lower(p.nombre) = lower(trim(e.proveedor));
alter table public.evaluaciones_proveedor enable trigger evaluaciones_proveedor_updated_at;
create index evaluaciones_proveedor_proveedor_id_idx on public.evaluaciones_proveedor (proveedor_id, fecha_recepcion desc);

-- La recepción se guarda con el nombre: aquí se enlaza con su proveedor, y se crea si es nuevo
create or replace function private.vincular_proveedor()
returns trigger language plpgsql set search_path = '' as $$
begin
    new.proveedor := trim(new.proveedor);
    insert into public.proveedores (nombre) values (new.proveedor) on conflict (lower(nombre)) do nothing;
    select id, nombre into new.proveedor_id, new.proveedor
    from public.proveedores where lower(nombre) = lower(new.proveedor);
    return new;
end $$;
create trigger evaluaciones_proveedor_vincular before insert or update of proveedor, proveedor_id on public.evaluaciones_proveedor
    for each row execute function private.vincular_proveedor();

-- Si se corrige el nombre de un proveedor, se corrige también en sus recepciones
create or replace function private.renombrar_proveedor()
returns trigger language plpgsql set search_path = '' as $$
begin
    update public.evaluaciones_proveedor set proveedor = new.nombre where proveedor_id = new.id;
    return null;
end $$;
create trigger proveedores_renombrar after update of nombre on public.proveedores
    for each row when (old.nombre is distinct from new.nombre) execute function private.renombrar_proveedor();

alter table public.evaluaciones_proveedor alter column proveedor_id set not null;

-- Una recepción puede quedarse sin puntuar: los cuatro criterios vacíos (el total queda vacío, no 0)
alter table public.evaluaciones_proveedor
    alter column p_plazo drop not null,
    alter column p_envase drop not null,
    alter column p_documentacion drop not null,
    alter column p_administrativa drop not null,
    add constraint evaluaciones_proveedor_puntuada_entera
        check (num_nonnulls(p_plazo, p_envase, p_documentacion, p_administrativa) in (0, 4));

-- Una fila por proveedor, con o sin recepciones. avg() ignora las que no tienen puntuación.
create view public.proveedores_resumen with (security_invoker = true) as
select p.id, p.nombre, p.referencia, p.contacto, p.telefono, p.email, p.direccion,
    count(e.id)::int as recepciones,
    count(e.puntuacion_total)::int as valoradas,
    round(avg(e.puntuacion_total), 1)::float8 as media,
    (count(*) filter (where e.dictamen = 'Rechazado'))::int as rechazadas,
    max(e.fecha_recepcion) as ultima
from public.proveedores p
left join public.evaluaciones_proveedor e on e.proveedor_id = p.id
group by p.id;
