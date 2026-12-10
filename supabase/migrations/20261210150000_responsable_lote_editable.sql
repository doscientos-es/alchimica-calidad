-- Lotes: el responsable y la fecha de liberación se pueden editar.
-- Si llegan vacíos al tomar una decisión, se rellenan con el usuario actual y la fecha de hoy.
-- responsable_user sigue guardando siempre quién hizo el cambio realmente (trazabilidad).
create or replace function private.firmar_lote()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
    if new.decision = 'Pendiente' then
        new.responsable := null; new.fecha_revision := null; new.responsable_user := null;
    else
        new.responsable := coalesce(nullif(btrim(new.responsable), ''), private.nombre_actual(), 'Usuario');
        new.fecha_revision := coalesce(new.fecha_revision, current_date);
        if tg_op = 'INSERT'
            or new.decision is distinct from old.decision
            or new.responsable is distinct from old.responsable
            or new.fecha_revision is distinct from old.fecha_revision then
            new.responsable_user := auth.uid();
        else
            new.responsable_user := old.responsable_user;
        end if;
    end if;
    return new;
end;
$$;
