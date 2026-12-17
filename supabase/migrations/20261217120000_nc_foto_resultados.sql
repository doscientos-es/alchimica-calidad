-- La conformidad de una NC solo cubre los resultados del lote tal como estaban
-- cuando se dio. Al dar la primera conformidad (área o Calidad) se guarda una foto
-- de los resultados del lote: { especificacion_id: [valor_inicial, valor_comprobacion] }.
-- Si después cambia o aparece un resultado que falla, ya no queda cubierto.

alter table public.no_conformidades add column if not exists resultados_conformidad jsonb;

create or replace function private.foto_resultados_lote(p_lote uuid)
returns jsonb
language sql
stable
security definer
set search_path to ''
as $$
    select coalesce(jsonb_object_agg(r.especificacion_id::text, jsonb_build_array(r.valor_inicial, r.valor_comprobacion)), '{}'::jsonb)
    from public.resultados_ensayo r
    where r.lote_id = p_lote
$$;

create or replace function private.nc_foto_conformidad()
returns trigger
language plpgsql
set search_path to ''
as $$
declare
    v_conforme boolean := new.area_fecha is not null or new.calidad_fecha is not null;
    v_antes boolean := tg_op = 'UPDATE' and (old.area_fecha is not null or old.calidad_fecha is not null);
begin
    if not v_conforme or new.lote_id is null then
        new.resultados_conformidad := null;
    elsif not v_antes or new.lote_id is distinct from old.lote_id or old.resultados_conformidad is null then
        -- Conformidad recién dada (o NC pasada a otro lote): foto de los resultados de ahora
        new.resultados_conformidad := private.foto_resultados_lote(new.lote_id);
    else
        -- Sigue conforme: la foto no se toca (no se deja cambiar desde fuera)
        new.resultados_conformidad := old.resultados_conformidad;
    end if;
    return new;
end;
$$;

drop trigger if exists no_conformidades_foto on public.no_conformidades;
create trigger no_conformidades_foto before insert or update on public.no_conformidades
    for each row execute function private.nc_foto_conformidad();

-- El historial no muestra la foto como un cambio de la NC
do $$
declare
    v_def text := pg_get_functiondef('private.historial_registrar()'::regprocedure);
begin
    if position('resultados_conformidad' in v_def) = 0 then
        execute replace(v_def, '''area_nombre'', ''calidad_nombre'']', '''area_nombre'', ''calidad_nombre'', ''resultados_conformidad'']');
    end if;
end;
$$;

-- NC que ya tenían conformidad: se toma la foto de los resultados actuales
-- (así esos lotes siguen como estaban). Sin tocar updated_at.
alter table public.no_conformidades disable trigger no_conformidades_updated_at;
update public.no_conformidades nc
set resultados_conformidad = private.foto_resultados_lote(nc.lote_id)
where nc.lote_id is not null and (nc.area_fecha is not null or nc.calidad_fecha is not null);
alter table public.no_conformidades enable trigger no_conformidades_updated_at;
