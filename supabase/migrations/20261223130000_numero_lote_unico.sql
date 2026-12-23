-- El número de lote es único en toda la empresa, no solo dentro de cada producto.
-- Va con un trigger y no con un índice único porque ya hay números repetidos de antes:
-- esos lotes se pueden seguir editando, pero no se puede crear ni renombrar otro igual.
create or replace function private.numero_lote_unico()
returns trigger language plpgsql set search_path = '' as $$
declare
    v_numero text := lower(btrim(new.numero));
begin
    if tg_op = 'UPDATE' and v_numero = lower(btrim(old.numero)) then
        return new;
    end if;
    -- Dos altas a la vez con el mismo número esperan turno
    perform pg_advisory_xact_lock(hashtextextended('lote:' || v_numero, 0));
    if exists (select 1 from public.lotes where lower(btrim(numero)) = v_numero and id <> new.id) then
        raise exception 'Ya existe el número de lote %.', new.numero using errcode = 'unique_violation';
    end if;
    return new;
end $$;

create trigger lotes_numero_unico before insert or update of numero on public.lotes
    for each row execute function private.numero_lote_unico();
