-- DEV-375: permisos por sección y aislamiento de reclamaciones/adjuntos.
-- Las cuentas "usuario" quedan sin permisos hasta asignarles un perfil operativo.
create table public.role_permissions (
    rol text not null check (rol in ('usuario','almacen','laboratorio','tecnico','logistica','administracion')),
    seccion text not null check (seccion in ('panel','calidad','reclamaciones','proveedores','no_conformidad')),
    consultar boolean not null default false,
    crear boolean not null default false,
    editar boolean not null default false,
    aprobar boolean not null default false,
    ver_todas boolean not null default false,
    reasignar boolean not null default false,
    primary key (rol, seccion),
    check (consultar or not (crear or editar or aprobar or ver_todas or reasignar)),
    check (not aprobar or editar),
    check (not reasignar or (editar and ver_todas)),
    check (seccion = 'reclamaciones' or not (ver_todas or reasignar)),
    check (seccion <> 'panel' or not (crear or editar or aprobar)),
    check (seccion <> 'proveedores' or not aprobar)
);
alter table public.role_permissions enable row level security;
create policy "Leer permisos propios o administrar" on public.role_permissions for select to authenticated
using (rol = (select private.rol_actual()) or (select private.es_admin()));
create policy "Admin configura permisos" on public.role_permissions for update to authenticated
using ((select private.es_admin())) with check ((select private.es_admin()));
grant select, update on public.role_permissions to authenticated;
revoke insert, delete on public.role_permissions from authenticated;

insert into public.role_permissions (rol,seccion,consultar,crear,editar,aprobar)
select r.rol,s.seccion,
    r.rol <> 'usuario' and (s.seccion in ('panel','reclamaciones')
        or (s.seccion='calidad' and r.rol='laboratorio')
        or (s.seccion='proveedores' and r.rol in ('almacen','logistica','administracion'))
        or (s.seccion='no_conformidad' and r.rol in ('laboratorio','tecnico'))),
    r.rol <> 'usuario' and (s.seccion='reclamaciones'
        or (s.seccion='calidad' and r.rol='laboratorio')
        or (s.seccion='proveedores' and r.rol in ('almacen','administracion'))
        or (s.seccion='no_conformidad' and r.rol in ('laboratorio','tecnico'))),
    r.rol <> 'usuario' and (s.seccion='reclamaciones'
        or (s.seccion='calidad' and r.rol='laboratorio')
        or (s.seccion='proveedores' and r.rol in ('almacen','administracion'))
        or (s.seccion='no_conformidad' and r.rol in ('laboratorio','tecnico'))),
    r.rol='laboratorio' and s.seccion in ('calidad','no_conformidad')
from unnest(array['usuario','almacen','laboratorio','tecnico','logistica','administracion']) r(rol)
cross join unnest(array['panel','calidad','reclamaciones','proveedores','no_conformidad']) s(seccion);

alter table public.profiles drop constraint profiles_rol_check;
alter table public.profiles add constraint profiles_rol_check
check (rol in ('admin','usuario','almacen','laboratorio','tecnico','logistica','administracion'));

create or replace function private.tiene_permiso(p_seccion text, p_accion text)
returns boolean language sql stable security definer set search_path = '' as $$
 select coalesce((select p.activo and (p.rol='admin' or exists (
    select 1 from public.role_permissions rp where rp.rol=p.rol and rp.seccion=p_seccion
    and rp.consultar and case p_accion when 'consultar' then rp.consultar when 'crear' then rp.crear
        when 'editar' then rp.editar when 'aprobar' then rp.aprobar
        when 'ver_todas' then rp.ver_todas when 'reasignar' then rp.reasignar else false end
 )) from public.profiles p where p.id=auth.uid()),false)
$$;
revoke all on function private.tiene_permiso(text,text) from public,anon;
grant execute on function private.tiene_permiso(text,text) to authenticated;

alter table public.reclamaciones add column departamento text
check (departamento in ('almacen','laboratorio','tecnico','logistica','administracion'));
create index reclamaciones_departamento_idx on public.reclamaciones(departamento);

create or replace function private.puede_reclamacion(p_id uuid,p_accion text)
returns boolean language sql stable security definer set search_path = '' as $$
 select private.tiene_permiso('reclamaciones',p_accion) and exists (
    select 1 from public.reclamaciones r where r.id=p_id and (
      private.es_admin() or r.departamento=private.rol_actual()
      or private.tiene_permiso('reclamaciones','ver_todas')
    )
 )
$$;
create or replace function private.puede_archivo_reclamacion(p_path text,p_accion text)
returns boolean language sql stable set search_path = '' as $$
 select case when split_part(p_path,'/',1) ~ '^[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}$'
 then private.puede_reclamacion(split_part(p_path,'/',1)::uuid,p_accion) else false end
$$;
revoke all on function private.puede_reclamacion(uuid,text),private.puede_archivo_reclamacion(text,text) from public,anon;
grant execute on function private.puede_reclamacion(uuid,text),private.puede_archivo_reclamacion(text,text) to authenticated;

-- Retirar las políticas generales anteriores: una política permisiva adicional
-- permitiría saltarse la nueva matriz.
do $$ declare p record; begin
 for p in select tablename,policyname from pg_policies
 where schemaname='public' and tablename in (
 'productos','especificaciones','lotes','resultados_ensayo','evaluaciones_proveedor',
 'proveedores','no_conformidades','acciones_correctoras','reclamaciones','reclamacion_circuito','historial')
 loop execute format('drop policy %I on public.%I',p.policyname,p.tablename); end loop;
end $$;

create policy "Permiso consultar productos" on public.productos for select to authenticated using (private.tiene_permiso('calidad','consultar'));
create policy "Permiso crear productos" on public.productos for insert to authenticated with check (private.tiene_permiso('calidad','crear'));
create policy "Permiso editar productos" on public.productos for update to authenticated using (private.tiene_permiso('calidad','editar')) with check (private.tiene_permiso('calidad','editar'));
create policy "Admin borra productos" on public.productos for delete to authenticated using (private.es_admin());

create policy "Permiso consultar especificaciones" on public.especificaciones for select to authenticated using (private.tiene_permiso('calidad','consultar'));
create policy "Permiso crear especificaciones" on public.especificaciones for insert to authenticated with check ((private.tiene_permiso('calidad','crear') or private.tiene_permiso('calidad','editar')));
create policy "Permiso editar especificaciones" on public.especificaciones for update to authenticated using (private.tiene_permiso('calidad','editar')) with check (private.tiene_permiso('calidad','editar'));
create policy "Admin borra especificaciones" on public.especificaciones for delete to authenticated using (private.es_admin());
drop policy "Admin borra especificaciones" on public.especificaciones;
create policy "Editar detalle especificaciones" on public.especificaciones for delete to authenticated using (private.tiene_permiso('calidad','editar'));

create policy "Permiso consultar lotes" on public.lotes for select to authenticated using (private.tiene_permiso('calidad','consultar'));
create policy "Permiso crear lotes" on public.lotes for insert to authenticated with check (private.tiene_permiso('calidad','crear'));
create policy "Permiso editar lotes" on public.lotes for update to authenticated using (private.tiene_permiso('calidad','editar')) with check (private.tiene_permiso('calidad','editar'));
create policy "Admin borra lotes" on public.lotes for delete to authenticated using (private.es_admin());

create policy "Permiso consultar resultados_ensayo" on public.resultados_ensayo for select to authenticated using (private.tiene_permiso('calidad','consultar'));
create policy "Permiso crear resultados_ensayo" on public.resultados_ensayo for insert to authenticated with check ((private.tiene_permiso('calidad','crear') or private.tiene_permiso('calidad','editar')));
create policy "Permiso editar resultados_ensayo" on public.resultados_ensayo for update to authenticated using (private.tiene_permiso('calidad','editar')) with check (private.tiene_permiso('calidad','editar'));
create policy "Admin borra resultados_ensayo" on public.resultados_ensayo for delete to authenticated using (private.es_admin());
drop policy "Admin borra resultados_ensayo" on public.resultados_ensayo;
create policy "Editar detalle resultados_ensayo" on public.resultados_ensayo for delete to authenticated using (private.tiene_permiso('calidad','editar'));

create policy "Permiso consultar evaluaciones_proveedor" on public.evaluaciones_proveedor for select to authenticated using (private.tiene_permiso('proveedores','consultar'));
create policy "Permiso crear evaluaciones_proveedor" on public.evaluaciones_proveedor for insert to authenticated with check (private.tiene_permiso('proveedores','crear'));
create policy "Permiso editar evaluaciones_proveedor" on public.evaluaciones_proveedor for update to authenticated using (private.tiene_permiso('proveedores','editar')) with check (private.tiene_permiso('proveedores','editar'));
create policy "Admin borra evaluaciones_proveedor" on public.evaluaciones_proveedor for delete to authenticated using (private.es_admin());

create policy "Permiso consultar proveedores" on public.proveedores for select to authenticated using (private.tiene_permiso('proveedores','consultar'));
create policy "Permiso crear proveedores" on public.proveedores for insert to authenticated with check (private.tiene_permiso('proveedores','crear'));
create policy "Permiso editar proveedores" on public.proveedores for update to authenticated using (private.tiene_permiso('proveedores','editar')) with check (private.tiene_permiso('proveedores','editar'));
create policy "Admin borra proveedores" on public.proveedores for delete to authenticated using (private.es_admin());

create policy "Permiso consultar no_conformidades" on public.no_conformidades for select to authenticated using (private.tiene_permiso('no_conformidad','consultar') and (reclamacion_id is null or private.puede_reclamacion(reclamacion_id,'consultar')));
create policy "Permiso crear no_conformidades" on public.no_conformidades for insert to authenticated with check (private.tiene_permiso('no_conformidad','crear') and (reclamacion_id is null or private.puede_reclamacion(reclamacion_id,'consultar')));
create policy "Permiso editar no_conformidades" on public.no_conformidades for update to authenticated using (private.tiene_permiso('no_conformidad','editar') and (reclamacion_id is null or private.puede_reclamacion(reclamacion_id,'consultar'))) with check (private.tiene_permiso('no_conformidad','editar') and (reclamacion_id is null or private.puede_reclamacion(reclamacion_id,'consultar')));
create policy "Admin borra no_conformidades" on public.no_conformidades for delete to authenticated using (private.es_admin());

create policy "Permiso consultar acciones_correctoras" on public.acciones_correctoras for select to authenticated using (private.tiene_permiso('no_conformidad','consultar') and exists(select 1 from public.no_conformidades nc where nc.id=no_conformidad_id));
create policy "Permiso crear acciones_correctoras" on public.acciones_correctoras for insert to authenticated with check ((private.tiene_permiso('no_conformidad','crear') or private.tiene_permiso('no_conformidad','editar')) and exists(select 1 from public.no_conformidades nc where nc.id=no_conformidad_id));
create policy "Permiso editar acciones_correctoras" on public.acciones_correctoras for update to authenticated using (private.tiene_permiso('no_conformidad','editar') and exists(select 1 from public.no_conformidades nc where nc.id=no_conformidad_id)) with check (private.tiene_permiso('no_conformidad','editar') and exists(select 1 from public.no_conformidades nc where nc.id=no_conformidad_id));
create policy "Admin borra acciones_correctoras" on public.acciones_correctoras for delete to authenticated using (private.es_admin());
drop policy "Admin borra acciones_correctoras" on public.acciones_correctoras;
create policy "Editar detalle acciones_correctoras" on public.acciones_correctoras for delete to authenticated using (private.tiene_permiso('no_conformidad','editar') and exists(select 1 from public.no_conformidades nc where nc.id=no_conformidad_id));

-- Evaluar la fila directamente permite también INSERT ... RETURNING: una
-- función STABLE que vuelva a consultar la tabla aún no ve el alta de ese comando.
create policy "Consultar reclamaciones asignadas" on public.reclamaciones for select to authenticated using (
 private.tiene_permiso('reclamaciones','consultar') and
 (departamento=private.rol_actual() or private.tiene_permiso('reclamaciones','ver_todas'))
);
create policy "Crear reclamacion asignada" on public.reclamaciones for insert to authenticated with check (
 private.tiene_permiso('reclamaciones','crear') and departamento is not null and
 (departamento=private.rol_actual() or private.tiene_permiso('reclamaciones','reasignar'))
);
create policy "Editar reclamacion asignada" on public.reclamaciones for update to authenticated
 using (private.puede_reclamacion(id,'editar'))
 with check (private.tiene_permiso('reclamaciones','editar') and
 (departamento=private.rol_actual() or private.tiene_permiso('reclamaciones','ver_todas') or private.tiene_permiso('reclamaciones','reasignar')));
create policy "Admin borra reclamacion" on public.reclamaciones for delete to authenticated using (private.es_admin());
create policy "Consultar circuito asignado" on public.reclamacion_circuito for select to authenticated using (private.puede_reclamacion(reclamacion_id,'consultar'));
create policy "Crear circuito asignado" on public.reclamacion_circuito for insert to authenticated with check (private.puede_reclamacion(reclamacion_id,'editar') or private.puede_reclamacion(reclamacion_id,'crear'));
create policy "Editar circuito asignado" on public.reclamacion_circuito for update to authenticated using (private.puede_reclamacion(reclamacion_id,'editar')) with check (private.puede_reclamacion(reclamacion_id,'editar'));
create policy "Borrar circuito asignado" on public.reclamacion_circuito for delete to authenticated using (private.puede_reclamacion(reclamacion_id,'editar'));

create policy "Consultar historial autorizado" on public.historial for select to authenticated using (
 (tipo='Lote' and private.tiene_permiso('calidad','consultar'))
 or (tipo='No conformidad' and private.tiene_permiso('no_conformidad','consultar')
     and (private.es_admin() or exists(select 1 from public.no_conformidades nc where nc.id=registro_id)))
);
drop policy if exists "Leer anexos de reclamaciones" on storage.objects;
drop policy if exists "Subir anexos de reclamaciones" on storage.objects;
drop policy if exists "Borrar anexos de reclamaciones" on storage.objects;
create policy "Consultar anexos asignados" on storage.objects for select to authenticated using (
 bucket_id='reclamaciones' and private.puede_archivo_reclamacion(name,'consultar'));
create policy "Subir anexos asignados" on storage.objects for insert to authenticated with check (
 bucket_id='reclamaciones' and (private.puede_archivo_reclamacion(name,'editar') or private.puede_archivo_reclamacion(name,'crear')));
create policy "Borrar anexos asignados" on storage.objects for delete to authenticated using (
 bucket_id='reclamaciones' and private.puede_archivo_reclamacion(name,'editar'));

-- La asignación y las conformidades se validan también ante escrituras API directas.
create or replace function private.validar_reclamacion()
returns trigger language plpgsql set search_path = '' as $$
begin
 if tg_op='INSERT' then
   if new.departamento is null then raise exception 'Asigna un departamento responsable.' using errcode='23514'; end if;
 elsif new.departamento is distinct from old.departamento and not private.tiene_permiso('reclamaciones','reasignar') then
   raise exception 'No tienes permiso para reasignar la reclamación.' using errcode='42501';
 end if;
 if ((tg_op='INSERT' and (new.ventas_fecha is not null or new.area_fecha is not null or new.gerencia_fecha is not null or new.estado='Cerrada'))
 or (tg_op='UPDATE' and (new.ventas_fecha is distinct from old.ventas_fecha or new.area_fecha is distinct from old.area_fecha
 or new.gerencia_fecha is distinct from old.gerencia_fecha or (new.estado='Cerrada' and old.estado<>'Cerrada'))))
 and not private.tiene_permiso('reclamaciones','aprobar') then
   raise exception 'No tienes permiso para aprobar la reclamación.' using errcode='42501';
 end if;
 return new;
end $$;
create trigger aa_reclamaciones_permisos before insert or update on public.reclamaciones
for each row execute function private.validar_reclamacion();

create or replace function private.validar_aprobacion_calidad()
returns trigger language plpgsql set search_path = '' as $$
declare cambio boolean; seccion text;
begin
 if tg_table_name='lotes' then
   seccion:='calidad';
   if tg_op='INSERT' then cambio:=new.decision<>'Pendiente';
   else cambio:=new.decision is distinct from old.decision or new.responsable is distinct from old.responsable or new.fecha_revision is distinct from old.fecha_revision; end if;
 else
   seccion:='no_conformidad';
   if tg_op='INSERT' then cambio:=new.area_fecha is not null or new.calidad_fecha is not null;
   else cambio:=new.area_fecha is distinct from old.area_fecha or new.calidad_fecha is distinct from old.calidad_fecha; end if;
 end if;
 if cambio and not private.tiene_permiso(seccion,'aprobar') then
   raise exception 'No tienes permiso para aprobar en esta sección.' using errcode='42501';
 end if;
 return new;
end $$;
create trigger aa_lotes_permisos before insert or update on public.lotes for each row execute function private.validar_aprobacion_calidad();
create trigger aa_nc_permisos before insert or update on public.no_conformidades for each row execute function private.validar_aprobacion_calidad();

create or replace function private.proteger_mi_acceso()
returns trigger language plpgsql set search_path = '' as $$
begin
 if old.id=auth.uid() and (new.rol is distinct from old.rol or new.activo is distinct from old.activo) then
  raise exception 'No puedes cambiar tu propio rol ni acceso.' using errcode='42501';
 end if;
 return new;
end $$;
create trigger profiles_proteger_mi_acceso before update on public.profiles for each row execute function private.proteger_mi_acceso();
revoke all on function private.validar_reclamacion(),private.validar_aprobacion_calidad(),private.proteger_mi_acceso() from public,anon,authenticated;


-- La validación de subida también se configura en Storage; los objetos existentes se conservan.
update storage.buckets set file_size_limit=20971520,
allowed_mime_types=array['application/pdf','image/jpeg','image/png','image/webp','image/gif']
where id='reclamaciones';
