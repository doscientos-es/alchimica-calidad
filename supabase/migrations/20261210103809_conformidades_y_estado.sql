-- =====================================================================
-- Motivo y estado de la reclamación, y conformidades registradas por
-- el usuario que ha iniciado sesión (nombre y fecha los pone la base de
-- datos, no el navegador).
-- =====================================================================

alter table public.reclamaciones
    add column motivo text check (motivo in (
        'Mercancía equivocada / Preparación',
        'Calidad material / Desviación lote',
        'Inadecuación / Error prescripción',
        'Daños transporte / Retraso envío',
        'Error facturación / Tarifas'
    )),
    add column estado text not null default 'Abierta' check (estado in ('Abierta', 'En curso', 'Cerrada')),
    add column ventas_user   uuid,
    add column area_user     uuid,
    add column gerencia_user uuid;

alter table public.no_conformidades
    add column area_user    uuid,
    add column calidad_user uuid;

alter table public.lotes
    add column responsable_user uuid;

-- Nombre visible del usuario actual
create or replace function private.nombre_actual()
returns text
language sql
stable
security definer
set search_path = ''
as $$
    select coalesce(nullif(p.nombre, ''), p.email, 'Usuario')
    from public.profiles p
    where p.id = auth.uid()
$$;
revoke all on function private.nombre_actual() from public, anon;
grant execute on function private.nombre_actual() to authenticated;

-- ---------- Reclamaciones: ventas, área y gerencia ----------
create or replace function private.firmar_reclamacion()
returns trigger
language plpgsql
set search_path = ''
as $$
declare
    v_nombre text := coalesce(private.nombre_actual(), 'Usuario');
begin
    if tg_op = 'INSERT' or new.ventas_fecha is distinct from old.ventas_fecha then
        if new.ventas_fecha is null then new.ventas_user := null; new.ventas_nombre := null;
        else new.ventas_user := auth.uid(); new.ventas_nombre := v_nombre; new.ventas_fecha := current_date; end if;
    else new.ventas_user := old.ventas_user; new.ventas_nombre := old.ventas_nombre;
    end if;

    if tg_op = 'INSERT' or new.area_fecha is distinct from old.area_fecha then
        if new.area_fecha is null then new.area_user := null; new.area_nombre := null;
        else new.area_user := auth.uid(); new.area_nombre := v_nombre; new.area_fecha := current_date; end if;
    else new.area_user := old.area_user; new.area_nombre := old.area_nombre;
    end if;

    if tg_op = 'INSERT' or new.gerencia_fecha is distinct from old.gerencia_fecha then
        if new.gerencia_fecha is null then new.gerencia_user := null; new.gerencia_nombre := null;
        else new.gerencia_user := auth.uid(); new.gerencia_nombre := v_nombre; new.gerencia_fecha := current_date; end if;
    else new.gerencia_user := old.gerencia_user; new.gerencia_nombre := old.gerencia_nombre;
    end if;
    return new;
end;
$$;

create trigger reclamaciones_firmas before insert or update on public.reclamaciones
    for each row execute function private.firmar_reclamacion();

-- ---------- No conformidades: área y calidad ----------
create or replace function private.firmar_no_conformidad()
returns trigger
language plpgsql
set search_path = ''
as $$
declare
    v_nombre text := coalesce(private.nombre_actual(), 'Usuario');
begin
    if tg_op = 'INSERT' or new.area_fecha is distinct from old.area_fecha then
        if new.area_fecha is null then new.area_user := null; new.area_nombre := null;
        else new.area_user := auth.uid(); new.area_nombre := v_nombre; new.area_fecha := current_date; end if;
    else new.area_user := old.area_user; new.area_nombre := old.area_nombre;
    end if;

    if tg_op = 'INSERT' or new.calidad_fecha is distinct from old.calidad_fecha then
        if new.calidad_fecha is null then new.calidad_user := null; new.calidad_nombre := null;
        else new.calidad_user := auth.uid(); new.calidad_nombre := v_nombre; new.calidad_fecha := current_date; end if;
    else new.calidad_user := old.calidad_user; new.calidad_nombre := old.calidad_nombre;
    end if;
    return new;
end;
$$;

create trigger no_conformidades_firmas before insert or update on public.no_conformidades
    for each row execute function private.firmar_no_conformidad();

-- ---------- Lotes: la decisión de liberación queda a nombre de quien la toma ----------
create or replace function private.firmar_lote()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
    if tg_op = 'INSERT' or new.decision is distinct from old.decision then
        if new.decision = 'Pendiente' then
            new.responsable := null; new.fecha_revision := null; new.responsable_user := null;
        else
            new.responsable := coalesce(private.nombre_actual(), 'Usuario');
            new.fecha_revision := current_date;
            new.responsable_user := auth.uid();
        end if;
    else
        new.responsable := old.responsable; new.fecha_revision := old.fecha_revision;
        new.responsable_user := old.responsable_user;
    end if;
    return new;
end;
$$;

create trigger lotes_firma before insert or update on public.lotes
    for each row execute function private.firmar_lote();

revoke all on function private.firmar_reclamacion(), private.firmar_no_conformidad(), private.firmar_lote() from public, anon, authenticated;
