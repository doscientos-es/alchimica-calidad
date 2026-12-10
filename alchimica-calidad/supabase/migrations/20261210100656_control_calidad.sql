-- =====================================================================
-- Control de Calidad: productos, especificaciones, lotes y ensayos
-- =====================================================================

create table public.productos (
    id          uuid primary key default gen_random_uuid(),
    nombre      text not null,
    codigo      text,
    familia     text,
    version     text,
    created_by  uuid default auth.uid() references auth.users (id) on delete set null,
    created_at  timestamptz not null default now(),
    updated_at  timestamptz not null default now()
);
create unique index productos_codigo_unico on public.productos (lower(codigo)) where codigo is not null and codigo <> '';

-- Parámetros de ensayo de cada producto (mínimo / máximo / unidad / método)
create table public.especificaciones (
    id          uuid primary key default gen_random_uuid(),
    producto_id uuid not null references public.productos (id) on delete cascade,
    nombre      text not null,
    unidad      text,
    minimo      numeric,
    maximo      numeric,
    metodo      text,
    orden       integer not null default 0,
    created_at  timestamptz not null default now(),
    updated_at  timestamptz not null default now(),
    constraint especificaciones_rango check (minimo is null or maximo is null or minimo <= maximo)
);
create index especificaciones_producto_idx on public.especificaciones (producto_id, orden);

create table public.lotes (
    id                uuid primary key default gen_random_uuid(),
    producto_id       uuid not null references public.productos (id) on delete restrict,
    numero            text not null,
    fecha_fabricacion date,
    fabricante        text,
    tecnico           text,
    decision          text not null default 'Pendiente'
                      check (decision in ('Pendiente', 'Aprobado', 'Rechazado', 'Bloqueado')),
    responsable       text,
    fecha_revision    date,
    observaciones     text,
    created_by        uuid default auth.uid() references auth.users (id) on delete set null,
    created_at        timestamptz not null default now(),
    updated_at        timestamptz not null default now(),
    -- Una decisión distinta de Pendiente exige responsable y fecha (igual que en la app)
    constraint lotes_decision_firmada check (
        decision = 'Pendiente' or (coalesce(responsable, '') <> '' and fecha_revision is not null)
    )
);
create unique index lotes_numero_unico on public.lotes (producto_id, lower(numero));
create index lotes_fecha_idx on public.lotes (fecha_fabricacion desc);

-- Resultado de cada ensayo de un lote (valor inicial y recomprobación)
create table public.resultados_ensayo (
    id                 uuid primary key default gen_random_uuid(),
    lote_id            uuid not null references public.lotes (id) on delete cascade,
    especificacion_id  uuid not null references public.especificaciones (id) on delete cascade,
    valor_inicial      numeric,
    valor_comprobacion numeric,
    created_at         timestamptz not null default now(),
    updated_at         timestamptz not null default now(),
    unique (lote_id, especificacion_id)
);
create index resultados_especificacion_idx on public.resultados_ensayo (especificacion_id);

-- updated_at
create trigger productos_updated_at before update on public.productos
    for each row execute function private.set_updated_at();
create trigger especificaciones_updated_at before update on public.especificaciones
    for each row execute function private.set_updated_at();
create trigger lotes_updated_at before update on public.lotes
    for each row execute function private.set_updated_at();
create trigger resultados_updated_at before update on public.resultados_ensayo
    for each row execute function private.set_updated_at();

-- ---------- seguridad: leer = cualquier perfil activo, editar = admin/calidad, borrar = admin ----------
alter table public.productos         enable row level security;
alter table public.especificaciones  enable row level security;
alter table public.lotes             enable row level security;
alter table public.resultados_ensayo enable row level security;

create policy "Leer productos" on public.productos for select to authenticated using ((select private.puede_leer()));
create policy "Crear productos" on public.productos for insert to authenticated with check ((select private.puede_editar()));
create policy "Editar productos" on public.productos for update to authenticated using ((select private.puede_editar())) with check ((select private.puede_editar()));
create policy "Borrar productos" on public.productos for delete to authenticated using ((select private.es_admin()));

create policy "Leer especificaciones" on public.especificaciones for select to authenticated using ((select private.puede_leer()));
create policy "Crear especificaciones" on public.especificaciones for insert to authenticated with check ((select private.puede_editar()));
create policy "Editar especificaciones" on public.especificaciones for update to authenticated using ((select private.puede_editar())) with check ((select private.puede_editar()));
create policy "Borrar especificaciones" on public.especificaciones for delete to authenticated using ((select private.puede_editar()));

create policy "Leer lotes" on public.lotes for select to authenticated using ((select private.puede_leer()));
create policy "Crear lotes" on public.lotes for insert to authenticated with check ((select private.puede_editar()));
create policy "Editar lotes" on public.lotes for update to authenticated using ((select private.puede_editar())) with check ((select private.puede_editar()));
create policy "Borrar lotes" on public.lotes for delete to authenticated using ((select private.es_admin()));

create policy "Leer resultados" on public.resultados_ensayo for select to authenticated using ((select private.puede_leer()));
create policy "Crear resultados" on public.resultados_ensayo for insert to authenticated with check ((select private.puede_editar()));
create policy "Editar resultados" on public.resultados_ensayo for update to authenticated using ((select private.puede_editar())) with check ((select private.puede_editar()));
create policy "Borrar resultados" on public.resultados_ensayo for delete to authenticated using ((select private.puede_editar()));
