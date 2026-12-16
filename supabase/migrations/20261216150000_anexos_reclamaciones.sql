-- Archivos adjuntos de las reclamaciones (Documentación anexa vinculada).
-- Bucket privado; cada archivo va en <reclamacion_id>/<anexo>/<nombre>.
-- Leer: cualquier usuario con acceso a la app. Subir y borrar: quien puede editar.
insert into storage.buckets (id, name, public, file_size_limit)
values ('reclamaciones', 'reclamaciones', false, 20971520)
on conflict (id) do nothing;

create policy "Leer anexos de reclamaciones" on storage.objects for select to authenticated
    using (bucket_id = 'reclamaciones' and (select private.puede_leer()));
create policy "Subir anexos de reclamaciones" on storage.objects for insert to authenticated
    with check (bucket_id = 'reclamaciones' and (select private.puede_editar()));
create policy "Borrar anexos de reclamaciones" on storage.objects for delete to authenticated
    using (bucket_id = 'reclamaciones' and (select private.puede_editar()));
