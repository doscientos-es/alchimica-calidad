-- Conciliar la primera aplicación remota de DEV-375 con la revisión aprobada.
-- Idempotente sobre la migración principal ya corregida del repositorio.
alter table public.role_permissions drop constraint if exists role_permissions_check2;
alter table public.role_permissions add constraint role_permissions_check2 check (not reasignar or (editar and ver_todas));
alter table public.role_permissions drop constraint if exists role_permissions_check4;
alter table public.role_permissions add constraint role_permissions_check4 check (seccion <> 'panel' or not (crear or editar or aprobar));
alter table public.role_permissions drop constraint if exists role_permissions_check5;
alter table public.role_permissions add constraint role_permissions_check5 check (seccion <> 'proveedores' or not aprobar);
drop policy if exists "Permiso crear especificaciones" on public.especificaciones;
create policy "Permiso crear especificaciones" on public.especificaciones for insert to authenticated with check ((private.tiene_permiso('calidad','crear') or private.tiene_permiso('calidad','editar')));
drop policy if exists "Permiso crear resultados_ensayo" on public.resultados_ensayo;
create policy "Permiso crear resultados_ensayo" on public.resultados_ensayo for insert to authenticated with check ((private.tiene_permiso('calidad','crear') or private.tiene_permiso('calidad','editar')));
drop policy if exists "Permiso crear acciones_correctoras" on public.acciones_correctoras;
create policy "Permiso crear acciones_correctoras" on public.acciones_correctoras for insert to authenticated with check ((private.tiene_permiso('no_conformidad','crear') or private.tiene_permiso('no_conformidad','editar')) and exists(select 1 from public.no_conformidades nc where nc.id=no_conformidad_id));
drop policy if exists "Consultar reclamaciones asignadas" on public.reclamaciones;
create policy "Consultar reclamaciones asignadas" on public.reclamaciones for select to authenticated using (
 private.tiene_permiso('reclamaciones','consultar') and
 (departamento=private.rol_actual() or private.tiene_permiso('reclamaciones','ver_todas'))
);
drop policy if exists "Crear circuito asignado" on public.reclamacion_circuito;
create policy "Crear circuito asignado" on public.reclamacion_circuito for insert to authenticated with check (private.puede_reclamacion(reclamacion_id,'editar') or private.puede_reclamacion(reclamacion_id,'crear'));
drop policy if exists "Subir anexos asignados" on storage.objects;
create policy "Subir anexos asignados" on storage.objects for insert to authenticated with check (
 bucket_id='reclamaciones' and (private.puede_archivo_reclamacion(name,'editar') or private.puede_archivo_reclamacion(name,'crear')));
update storage.buckets set file_size_limit=20971520, allowed_mime_types=array['application/pdf','image/jpeg','image/png','image/webp','image/gif'] where id='reclamaciones';

