-- El motivo de la reclamación pasa a ser texto libre: se quita la lista cerrada de valores.
alter table public.reclamaciones drop constraint if exists reclamaciones_motivo_check;
