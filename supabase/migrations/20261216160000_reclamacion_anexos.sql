-- Anexos adicionales de una reclamación (además de los 4 fijos de la tabla reclamaciones).
-- Sus archivos van en Storage: reclamaciones/<reclamacion_id>/<anexo_id>/<archivo>.
create table public.reclamacion_anexos (
    id              uuid primary key default gen_random_uuid(),
    reclamacion_id  uuid not null references public.reclamaciones (id) on delete cascade,
    titulo          text not null,
    nota            text,
    orden           integer not null default 0,
    created_by      uuid default auth.uid() references auth.users (id) on delete set null,
    created_at      timestamptz not null default now(),
    updated_at      timestamptz not null default now()
);
create index reclamacion_anexos_reclamacion_idx on public.reclamacion_anexos (reclamacion_id, orden);
create index reclamacion_anexos_created_by_idx on public.reclamacion_anexos (created_by);

create trigger reclamacion_anexos_updated_at before update on public.reclamacion_anexos
    for each row execute function private.set_updated_at();

alter table public.reclamacion_anexos enable row level security;
create policy "Leer anexos" on public.reclamacion_anexos for select to authenticated using ((select private.puede_leer()));
create policy "Crear anexos" on public.reclamacion_anexos for insert to authenticated with check ((select private.puede_editar()));
create policy "Editar anexos" on public.reclamacion_anexos for update to authenticated using ((select private.puede_editar())) with check ((select private.puede_editar()));
create policy "Borrar anexos" on public.reclamacion_anexos for delete to authenticated using ((select private.puede_editar()));
