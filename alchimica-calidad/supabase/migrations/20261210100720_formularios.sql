-- =====================================================================
-- Formularios: reclamaciones (F-COM-01), evaluación de proveedores
-- (F-COM-02) y no conformidades (F-CAL-01)
-- =====================================================================

-- ---------- F-COM-01 Reclamaciones ----------
create table public.reclamaciones (
    id                 uuid primary key default gen_random_uuid(),
    numero             text not null unique,
    fecha_recepcion    date,
    cliente            text,
    producto           text,
    lote               text,
    cantidad_afectada  text,
    descripcion        text,
    -- Documentación anexa
    anexo_ensayos      text,
    anexo_albaran      text,
    anexo_fotos        text,
    anexo_abono        text,
    -- Coste económico
    coste_producto     numeric(12, 2) not null default 0,
    detalle_producto   text,
    coste_portes       numeric(12, 2) not null default 0,
    detalle_portes     text,
    coste_personal     numeric(12, 2) not null default 0,
    detalle_personal   text,
    coste_total        numeric(12, 2) generated always as (coste_producto + coste_portes + coste_personal) stored,
    -- Validación y cierre
    ventas_nombre      text,
    ventas_fecha       date,
    area_nombre        text,
    area_fecha         date,
    gerencia_nombre    text,
    gerencia_fecha     date,
    created_by         uuid default auth.uid() references auth.users (id) on delete set null,
    created_at         timestamptz not null default now(),
    updated_at         timestamptz not null default now()
);

-- Circuito técnico por departamento (1.0 Almacén … 5.0 Administración)
create table public.reclamacion_circuito (
    id               uuid primary key default gen_random_uuid(),
    reclamacion_id   uuid not null references public.reclamaciones (id) on delete cascade,
    codigo           text not null check (codigo in ('1.0', '2.0', '3.0', '4.0', '5.0')),
    destino          text not null check (destino in ('Almacén', 'Laboratorio', 'Técnico', 'Logística', 'Administración')),
    fecha_envio      date,
    fecha_respuesta  date,
    dias             integer check (dias is null or dias >= 0),
    created_at       timestamptz not null default now(),
    updated_at       timestamptz not null default now(),
    unique (reclamacion_id, codigo)
);

-- ---------- F-COM-02 Recepción y evaluación de proveedores ----------
create table public.evaluaciones_proveedor (
    id                     uuid primary key default gen_random_uuid(),
    numero_entrada         text not null unique,
    fecha_recepcion        date,
    proveedor              text not null,
    materia_prima          text,
    lote_proveedor         text,
    albaran                text,
    cantidad               text,
    p_plazo                smallint not null default 10 check (p_plazo between 0 and 10),
    p_envase               smallint not null default 10 check (p_envase between 0 and 10),
    p_documentacion        smallint not null default 10 check (p_documentacion between 0 and 10),
    p_administrativa       smallint not null default 10 check (p_administrativa between 0 and 10),
    puntuacion_total       smallint generated always as (p_plazo + p_envase + p_documentacion + p_administrativa) stored,
    dictamen               text check (dictamen in ('Aceptado', 'Rechazado')),
    observaciones          text,
    created_by             uuid default auth.uid() references auth.users (id) on delete set null,
    created_at             timestamptz not null default now(),
    updated_at             timestamptz not null default now()
);
create index evaluaciones_proveedor_idx on public.evaluaciones_proveedor (lower(proveedor), fecha_recepcion desc);

-- ---------- F-CAL-01 No conformidad y acción correctora ----------
create table public.no_conformidades (
    id                  uuid primary key default gen_random_uuid(),
    numero              text not null unique,
    fecha_apertura      date,
    area                text check (area in ('Fabricación / Planta', 'Laboratorio / Calidad', 'Logística / Almacén', 'Compras / Proveedores', 'I+D / Diseño')),
    reclamacion_id      uuid references public.reclamaciones (id) on delete set null,
    origen              text check (origen in ('Autocontrol interno', 'Reclamación de cliente', 'Auditoría interna / externa', 'Incidencia de proveedor')),
    descripcion         text,
    causa_raiz          text,
    fecha_verificacion  date,
    eficaz              boolean,
    evidencias          text,
    area_nombre         text,
    area_fecha          date,
    calidad_nombre      text,
    calidad_fecha       date,
    created_by          uuid default auth.uid() references auth.users (id) on delete set null,
    created_at          timestamptz not null default now(),
    updated_at          timestamptz not null default now()
);
create index no_conformidades_reclamacion_idx on public.no_conformidades (reclamacion_id);

create table public.acciones_correctoras (
    id                 uuid primary key default gen_random_uuid(),
    no_conformidad_id  uuid not null references public.no_conformidades (id) on delete cascade,
    descripcion        text not null,
    responsable        text,
    fecha_limite       date,
    orden              integer not null default 0,
    created_at         timestamptz not null default now(),
    updated_at         timestamptz not null default now()
);
create index acciones_correctoras_nc_idx on public.acciones_correctoras (no_conformidad_id, orden);

-- updated_at
create trigger reclamaciones_updated_at before update on public.reclamaciones
    for each row execute function private.set_updated_at();
create trigger reclamacion_circuito_updated_at before update on public.reclamacion_circuito
    for each row execute function private.set_updated_at();
create trigger evaluaciones_proveedor_updated_at before update on public.evaluaciones_proveedor
    for each row execute function private.set_updated_at();
create trigger no_conformidades_updated_at before update on public.no_conformidades
    for each row execute function private.set_updated_at();
create trigger acciones_correctoras_updated_at before update on public.acciones_correctoras
    for each row execute function private.set_updated_at();

-- ---------- seguridad ----------
alter table public.reclamaciones          enable row level security;
alter table public.reclamacion_circuito   enable row level security;
alter table public.evaluaciones_proveedor enable row level security;
alter table public.no_conformidades       enable row level security;
alter table public.acciones_correctoras   enable row level security;

create policy "Leer reclamaciones" on public.reclamaciones for select to authenticated using ((select private.puede_leer()));
create policy "Crear reclamaciones" on public.reclamaciones for insert to authenticated with check ((select private.puede_editar()));
create policy "Editar reclamaciones" on public.reclamaciones for update to authenticated using ((select private.puede_editar())) with check ((select private.puede_editar()));
create policy "Borrar reclamaciones" on public.reclamaciones for delete to authenticated using ((select private.es_admin()));

create policy "Leer circuito" on public.reclamacion_circuito for select to authenticated using ((select private.puede_leer()));
create policy "Crear circuito" on public.reclamacion_circuito for insert to authenticated with check ((select private.puede_editar()));
create policy "Editar circuito" on public.reclamacion_circuito for update to authenticated using ((select private.puede_editar())) with check ((select private.puede_editar()));
create policy "Borrar circuito" on public.reclamacion_circuito for delete to authenticated using ((select private.puede_editar()));

create policy "Leer evaluaciones" on public.evaluaciones_proveedor for select to authenticated using ((select private.puede_leer()));
create policy "Crear evaluaciones" on public.evaluaciones_proveedor for insert to authenticated with check ((select private.puede_editar()));
create policy "Editar evaluaciones" on public.evaluaciones_proveedor for update to authenticated using ((select private.puede_editar())) with check ((select private.puede_editar()));
create policy "Borrar evaluaciones" on public.evaluaciones_proveedor for delete to authenticated using ((select private.es_admin()));

create policy "Leer no conformidades" on public.no_conformidades for select to authenticated using ((select private.puede_leer()));
create policy "Crear no conformidades" on public.no_conformidades for insert to authenticated with check ((select private.puede_editar()));
create policy "Editar no conformidades" on public.no_conformidades for update to authenticated using ((select private.puede_editar())) with check ((select private.puede_editar()));
create policy "Borrar no conformidades" on public.no_conformidades for delete to authenticated using ((select private.es_admin()));

create policy "Leer acciones" on public.acciones_correctoras for select to authenticated using ((select private.puede_leer()));
create policy "Crear acciones" on public.acciones_correctoras for insert to authenticated with check ((select private.puede_editar()));
create policy "Editar acciones" on public.acciones_correctoras for update to authenticated using ((select private.puede_editar())) with check ((select private.puede_editar()));
create policy "Borrar acciones" on public.acciones_correctoras for delete to authenticated using ((select private.puede_editar()));
