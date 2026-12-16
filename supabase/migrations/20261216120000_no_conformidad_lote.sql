-- No conformidades ligadas a un lote y a su producto.
-- Al guardar un lote como Rechazado o Bloqueado, la app abre una NC con lote_id y producto_id.
alter table public.no_conformidades
    add column lote_id     uuid references public.lotes (id) on delete set null,
    add column producto_id uuid references public.productos (id) on delete set null;

create index no_conformidades_lote_idx     on public.no_conformidades (lote_id);
create index no_conformidades_producto_idx on public.no_conformidades (producto_id);
