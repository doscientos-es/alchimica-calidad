-- Historial de cambios de lotes (con sus resultados de ensayo) y de no conformidades
-- (con sus acciones correctoras). Lo rellenan los triggers; desde la app solo se lee.

create table public.historial (
    id bigint generated always as identity primary key,
    created_at timestamptz not null default now(),
    tipo text not null check (tipo in ('Lote', 'No conformidad')),
    registro_id uuid not null,
    referencia text,
    accion text not null check (accion in ('Creado', 'Modificado', 'Eliminado')),
    -- [{ campo, antes, despues }]
    cambios jsonb not null default '[]'::jsonb,
    user_id uuid,
    usuario text
);
create index historial_fecha_idx on public.historial (created_at desc);
create index historial_registro_idx on public.historial (registro_id);

alter table public.historial enable row level security;
create policy "historial: leer" on public.historial for select to authenticated using (private.puede_leer());

-- Diferencias entre dos filas (jsonb), sin los campos excluidos
create or replace function private.historial_diff(o jsonb, n jsonb, excluir text[])
returns jsonb
language sql
immutable
set search_path = ''
as $$
    select coalesce(jsonb_agg(jsonb_build_object('campo', k, 'antes', o -> k, 'despues', n -> k) order by k), '[]'::jsonb)
    from jsonb_object_keys(n) k
    where not (k = any (excluir))
      and coalesce(o -> k, 'null'::jsonb) is distinct from coalesce(n -> k, 'null'::jsonb)
$$;

-- Anota un cambio. Si el mismo usuario tocó el mismo registro hace menos de 15 s
-- (p. ej. el lote y luego sus ensayos en el mismo guardado), se junta en la misma entrada.
create or replace function private.historial_anotar(p_tipo text, p_id uuid, p_ref text, p_accion text, p_cambios jsonb)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
    v_id bigint;
    v_cambios jsonb;
    c jsonb;
    i int;
    previo jsonb;
    unido jsonb;
begin
    if p_accion <> 'Eliminado' then
        select h.id, h.cambios into v_id, v_cambios
        from public.historial h
        where h.registro_id = p_id and h.user_id is not distinct from auth.uid()
          and h.accion <> 'Eliminado' and h.created_at > now() - interval '15 seconds'
        order by h.id desc limit 1;
    end if;

    if v_id is null then
        if p_accion = 'Modificado' and jsonb_array_length(p_cambios) = 0 then return; end if;
        insert into public.historial (tipo, registro_id, referencia, accion, cambios, user_id, usuario)
        values (p_tipo, p_id, p_ref, p_accion, p_cambios, auth.uid(), coalesce(private.nombre_actual(), 'Sistema'));
        return;
    end if;

    -- Se junta campo a campo: se conserva el "antes" más antiguo y el "después" más reciente
    for c in select * from jsonb_array_elements(p_cambios) loop
        i := null;
        select (e.ord - 1)::int, e.val into i, previo
        from jsonb_array_elements(v_cambios) with ordinality e(val, ord)
        where e.val ->> 'campo' = c ->> 'campo' limit 1;
        if i is null then
            v_cambios := v_cambios || jsonb_build_array(c);
        else
            unido := jsonb_build_object('campo', c ->> 'campo', 'antes', previo -> 'antes', 'despues', c -> 'despues');
            if coalesce(unido -> 'antes', 'null'::jsonb) = coalesce(unido -> 'despues', 'null'::jsonb) then
                v_cambios := v_cambios - i;
            else
                v_cambios := jsonb_set(v_cambios, array[i::text], unido);
            end if;
        end if;
    end loop;

    update public.historial h set cambios = v_cambios, referencia = coalesce(p_ref, h.referencia) where h.id = v_id;
    -- Una modificación que se ha quedado sin cambios (p. ej. acciones borradas y vueltas a crear iguales) sobra
    delete from public.historial h where h.id = v_id and h.accion = 'Modificado' and jsonb_array_length(h.cambios) = 0;
end;
$$;

create or replace function private.historial_registrar()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
    o jsonb := case when tg_op = 'INSERT' then '{}'::jsonb else to_jsonb(old) end;
    n jsonb := case when tg_op = 'DELETE' then '{}'::jsonb else to_jsonb(new) end;
    fila jsonb := case when tg_op = 'DELETE' then to_jsonb(old) else to_jsonb(new) end;
    accion text := case tg_op when 'INSERT' then 'Creado' when 'UPDATE' then 'Modificado' else 'Eliminado' end;
    v_ref text;
    v_nombre text;
    v_cambios jsonb := '[]'::jsonb;
    v_padre uuid;
    texto_o text;
    texto_n text;
begin
    if tg_table_name = 'lotes' then
        if o ? 'producto_id' then o := jsonb_set(o, '{producto_id}', coalesce(to_jsonb((select p.nombre from public.productos p where p.id = (o ->> 'producto_id')::uuid)), 'null')); end if;
        if n ? 'producto_id' then n := jsonb_set(n, '{producto_id}', coalesce(to_jsonb((select p.nombre from public.productos p where p.id = (n ->> 'producto_id')::uuid)), 'null')); end if;
        if tg_op <> 'DELETE' then
            v_cambios := private.historial_diff(o, n, array['id', 'created_at', 'updated_at', 'created_by', 'responsable_user']);
        end if;
        perform private.historial_anotar('Lote', (fila ->> 'id')::uuid, fila ->> 'numero', accion, v_cambios);

    elsif tg_table_name = 'no_conformidades' then
        if o ? 'lote_id' then o := jsonb_set(o, '{lote_id}', coalesce(to_jsonb((select l.numero from public.lotes l where l.id = (o ->> 'lote_id')::uuid)), 'null')); end if;
        if n ? 'lote_id' then n := jsonb_set(n, '{lote_id}', coalesce(to_jsonb((select l.numero from public.lotes l where l.id = (n ->> 'lote_id')::uuid)), 'null')); end if;
        if o ? 'producto_id' then o := jsonb_set(o, '{producto_id}', coalesce(to_jsonb((select p.nombre from public.productos p where p.id = (o ->> 'producto_id')::uuid)), 'null')); end if;
        if n ? 'producto_id' then n := jsonb_set(n, '{producto_id}', coalesce(to_jsonb((select p.nombre from public.productos p where p.id = (n ->> 'producto_id')::uuid)), 'null')); end if;
        if o ? 'reclamacion_id' then o := jsonb_set(o, '{reclamacion_id}', coalesce(to_jsonb((select r.numero from public.reclamaciones r where r.id = (o ->> 'reclamacion_id')::uuid)), 'null')); end if;
        if n ? 'reclamacion_id' then n := jsonb_set(n, '{reclamacion_id}', coalesce(to_jsonb((select r.numero from public.reclamaciones r where r.id = (n ->> 'reclamacion_id')::uuid)), 'null')); end if;
        if tg_op <> 'DELETE' then
            v_cambios := private.historial_diff(o, n, array['id', 'created_at', 'updated_at', 'created_by', 'area_user', 'calidad_user', 'area_nombre', 'calidad_nombre']);
        end if;
        perform private.historial_anotar('No conformidad', (fila ->> 'id')::uuid, fila ->> 'numero', accion, v_cambios);

    elsif tg_table_name = 'resultados_ensayo' then
        v_padre := (fila ->> 'lote_id')::uuid;
        select l.numero into v_ref from public.lotes l where l.id = v_padre;
        if not found then return null; end if; -- el lote se está borrando
        select e.nombre into v_nombre from public.especificaciones e where e.id = (fila ->> 'especificacion_id')::uuid;
        v_nombre := coalesce(v_nombre, 'Ensayo');
        if coalesce(o -> 'valor_inicial', 'null') is distinct from coalesce(n -> 'valor_inicial', 'null') then
            v_cambios := v_cambios || jsonb_build_array(jsonb_build_object('campo', 'ensayo:' || v_nombre || ' · inicial', 'antes', o -> 'valor_inicial', 'despues', n -> 'valor_inicial'));
        end if;
        if coalesce(o -> 'valor_comprobacion', 'null') is distinct from coalesce(n -> 'valor_comprobacion', 'null') then
            v_cambios := v_cambios || jsonb_build_array(jsonb_build_object('campo', 'ensayo:' || v_nombre || ' · comprobación', 'antes', o -> 'valor_comprobacion', 'despues', n -> 'valor_comprobacion'));
        end if;
        perform private.historial_anotar('Lote', v_padre, v_ref, 'Modificado', v_cambios);

    elsif tg_table_name = 'acciones_correctoras' then
        v_padre := (fila ->> 'no_conformidad_id')::uuid;
        select nc.numero into v_ref from public.no_conformidades nc where nc.id = v_padre;
        if not found then return null; end if; -- la no conformidad se está borrando
        if tg_op <> 'INSERT' then
            texto_o := concat_ws(' · ', o ->> 'descripcion', nullif(o ->> 'responsable', ''), o ->> 'fecha_limite');
        end if;
        if tg_op <> 'DELETE' then
            texto_n := concat_ws(' · ', n ->> 'descripcion', nullif(n ->> 'responsable', ''), n ->> 'fecha_limite');
        end if;
        if texto_o is distinct from texto_n then
            v_cambios := jsonb_build_array(jsonb_build_object('campo', 'accion:' || ((fila ->> 'orden')::int + 1), 'antes', to_jsonb(texto_o), 'despues', to_jsonb(texto_n)));
        end if;
        perform private.historial_anotar('No conformidad', v_padre, v_ref, 'Modificado', v_cambios);
    end if;
    return null;
end;
$$;

revoke all on function private.historial_diff(jsonb, jsonb, text[]), private.historial_anotar(text, uuid, text, text, jsonb), private.historial_registrar() from public, anon, authenticated;

create trigger lotes_historial after insert or update or delete on public.lotes
    for each row execute function private.historial_registrar();
create trigger resultados_ensayo_historial after insert or update or delete on public.resultados_ensayo
    for each row execute function private.historial_registrar();
create trigger no_conformidades_historial after insert or update or delete on public.no_conformidades
    for each row execute function private.historial_registrar();
create trigger acciones_correctoras_historial after insert or update or delete on public.acciones_correctoras
    for each row execute function private.historial_registrar();

-- Punto de partida: la creación de los lotes y no conformidades que ya existían
insert into public.historial (created_at, tipo, registro_id, referencia, accion, user_id, usuario)
select l.created_at, 'Lote', l.id, l.numero, 'Creado', l.created_by, coalesce(nullif(p.nombre, ''), p.email, 'Sistema')
from public.lotes l left join public.profiles p on p.id = l.created_by;
insert into public.historial (created_at, tipo, registro_id, referencia, accion, user_id, usuario)
select nc.created_at, 'No conformidad', nc.id, nc.numero, 'Creado', nc.created_by, coalesce(nullif(p.nombre, ''), p.email, 'Sistema')
from public.no_conformidades nc left join public.profiles p on p.id = nc.created_by;
