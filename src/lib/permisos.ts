export const ROLES = [
    { id: 'usuario', label: 'Sin perfil operativo' },
    { id: 'almacen', label: 'Almacén' }, { id: 'laboratorio', label: 'Laboratorio' },
    { id: 'tecnico', label: 'Técnico' }, { id: 'logistica', label: 'Logística' },
    { id: 'administracion', label: 'Administración' }, { id: 'admin', label: 'Administrador' },
] as const
export const DEPARTAMENTOS = ROLES.filter(r => r.id !== 'usuario' && r.id !== 'admin')
export const SECCIONES = [
    { id: 'panel', label: 'Panel', ruta: '/' },
    { id: 'calidad', label: 'Control de Calidad', ruta: '/control-calidad' },
    { id: 'reclamaciones', label: 'Reclamaciones', ruta: '/reclamaciones' },
    { id: 'proveedores', label: 'Proveedores', ruta: '/proveedores' },
    { id: 'no_conformidad', label: 'No conformidad', ruta: '/no-conformidad' },
] as const
export type Seccion = typeof SECCIONES[number]['id']
export type Accion = 'consultar' | 'crear' | 'editar' | 'aprobar' | 'ver_todas' | 'reasignar'
export type Perfil = { rol: string; nombre: string | null; activo: boolean }
export type Permiso = { rol: string; seccion: Seccion } & Record<Accion, boolean>
export function tienePermiso(perfil: Perfil | null, permisos: Permiso[], seccion: Seccion, accion: Accion = 'consultar') {
    if (!perfil?.activo) return false
    if (perfil.rol === 'admin') return true
    const p = permisos.find(p => p.rol === perfil.rol && p.seccion === seccion)
    return !!(p?.consultar && p[accion])
}
export const nombreRol = (rol: string | null | undefined) => ROLES.find(r => r.id === rol)?.label ?? 'Sin asignar'
/** Conserva las dependencias de la matriz tanto al activar como al retirar permisos. */
export function cambiarPermiso(p: Permiso, accion: Accion, valor: boolean): Permiso {
    const n = { ...p, [accion]: valor }
    if (valor && accion !== 'consultar') n.consultar = true
    if (valor && (accion === 'aprobar' || accion === 'reasignar')) n.editar = true
    if (valor && accion === 'reasignar') n.ver_todas = true
    if (!valor && accion === 'ver_todas') n.reasignar = false
    if (!valor && accion === 'consultar') for (const k of ['crear','editar','aprobar','ver_todas','reasignar'] as const) n[k] = false
    if (!valor && accion === 'editar') { n.aprobar = false; n.reasignar = false }
    return n
}

