-- Índices para las claves foráneas created_by (recomendación del linter de Supabase)
create index productos_created_by_idx              on public.productos (created_by);
create index lotes_created_by_idx                  on public.lotes (created_by);
create index reclamaciones_created_by_idx          on public.reclamaciones (created_by);
create index evaluaciones_proveedor_created_by_idx on public.evaluaciones_proveedor (created_by);
create index no_conformidades_created_by_idx       on public.no_conformidades (created_by);
