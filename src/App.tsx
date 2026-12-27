import { SECCIONES, tienePermiso, nombreRol, type Accion, type Seccion, type Perfil, type Permiso } from './lib/permisos'
import { useEffect, useState, type ReactNode } from 'react'
import { Link, Navigate, NavLink, Outlet, useLocation } from 'react-router-dom'
import type { AuthSession } from '@doscientos/auth-core'
import { auth, supabase } from './lib/auth'
import type { FichaAbierta } from './lib/datos'
import { MenuUsuario } from './components/MenuUsuario'

/** Secciones de Control de Calidad, en el orden de sus pestañas. */
const seccionesCalidad = [
    { tab: '', texto: 'Resumen' },
    { tab: 'productos', texto: 'Productos y especificaciones' },
    { tab: 'lotes', texto: 'Lotes y ensayos' },
    { tab: 'historial', texto: 'Historial' },
]
const seccionesProveedores = [
    { tab: '', texto: 'Valoración' },
    { tab: 'proveedores', texto: 'Proveedores' },
]

/** Enlace del menú con sus secciones debajo, que solo se abren y se cierran con la flecha. */
function EnlaceDesplegable({ ruta, nombre, icono, secciones }: { ruta: string; nombre: string; icono: ReactNode; secciones: { tab: string; texto: string }[] }) {
    const { pathname, search } = useLocation()
    const [abierto, setAbierto] = useState(false)
    const tab = new URLSearchParams(search).get('tab') ?? ''
    const tabActiva = secciones.some(x => x.tab === tab) ? tab : ''
    const idSecciones = 'secciones-' + ruta.slice(1)
    return (
        <>
            <div className="relative mt-1">
                <NavLink to={ruta} className={({ isActive }) => 'flex items-center gap-2.5 rounded-md py-2 pr-10 pl-3 transition ' + (isActive ? 'bg-[#f4f4f5] font-semibold text-[#111111] [&_svg]:text-[#e1251b]' : 'hover:bg-[#fafafa] hover:text-[#111111]')}>
                    {icono}
                    {nombre}
                </NavLink>
                <button type="button" onClick={() => setAbierto(!abierto)} aria-expanded={abierto} aria-controls={idSecciones}
                    aria-label={(abierto ? 'Ocultar' : 'Mostrar') + ' secciones de ' + nombre}
                    className="absolute inset-y-0 right-1 my-auto flex size-7 cursor-pointer items-center justify-center rounded-md text-[#a1a1aa] transition hover:bg-[#e4e4e7] hover:text-[#111111]">
                    <svg className={'size-4 transition-transform duration-200 ' + (abierto ? 'rotate-180' : '')} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="m6 9 6 6 6-6" /></svg>
                </button>
            </div>
            <div id={idSecciones} inert={!abierto} className={'grid transition-[grid-template-rows,opacity] duration-200 ease-out ' + (abierto ? 'grid-rows-[1fr]' : 'grid-rows-[0fr] opacity-0')}>
                <div className="overflow-hidden">
                    <div className="mt-1 ml-[19px] space-y-0.5 border-l border-[#e4e4e7] pl-2 text-[12.5px]">
                        {secciones.map(x => {
                            const activa = pathname === ruta && tabActiva === x.tab
                            return (
                                <Link key={x.tab} to={ruta + (x.tab && '?tab=' + x.tab)} aria-current={activa ? 'page' : undefined}
                                    className={'relative block rounded-md px-2 py-[7px] whitespace-nowrap transition before:absolute before:inset-y-1.5 before:-left-[9px] before:w-0.5 before:rounded-full ' + (activa ? 'bg-[#fef2f2] font-semibold text-[#e1251b] before:bg-[#e1251b]' : 'text-[#71717a] hover:bg-[#f4f4f5] hover:text-[#111111]')}>{x.texto}</Link>
                            )
                        })}
                    </div>
                </div>
            </div>
        </>
    )
}

function App() {
    const { pathname, search } = useLocation()

    // Ficha abierta en la página actual (la página la comunica por el contexto)
    const [fichaAbierta, setFichaAbierta] = useState<FichaAbierta>(null)


    // Sesión de Supabase: undefined = comprobando, null = sin sesión
    const [sesion, setSesion] = useState<AuthSession | null | undefined>(auth ? undefined : null)
    useEffect(() => {
        if (!auth) return
        auth.getSession().then(setSesion).catch(() => setSesion(null))
        return auth.onAuthStateChange(setSesion)
    }, [])

    // Rol y nombre del usuario (tabla profiles de Supabase)
    const userId = sesion?.user.id
    const [acceso, setAcceso] = useState<{ userId: string; perfil: Perfil | null; permisos: Permiso[]; error: string } | null>(null)
    const perfil = acceso && acceso.userId === userId ? acceso.perfil : null
    const permisos = acceso && acceso.userId === userId ? acceso.permisos : []
    const puede = (seccion: Seccion, accion: Accion = 'consultar') => tienePermiso(perfil, permisos, seccion, accion)
    useEffect(() => {
        if (!supabase || !userId) return
        const sb = supabase
        let vigente = true
        const cargar = async () => {
            try {
                const { data, error } = await sb.from('profiles').select('rol, nombre, activo').eq('id', userId).maybeSingle()
                if (error || !data?.activo) throw new Error('Tu perfil no está activo o no se ha podido comprobar el acceso.')
                const r = data.rol === 'admin' ? { data: [], error: null } : await sb.from('role_permissions').select('*').eq('rol', data.rol)
                if (r.error) throw new Error('No se han podido comprobar los permisos.')
                if (vigente) setAcceso({ userId, perfil: data, permisos: r.data ?? [], error: '' })
            } catch (e) {
                if (vigente) setAcceso({ userId, perfil: null, permisos: [], error: e instanceof Error ? e.message : 'No se ha podido comprobar el acceso.' })
            }
        }
        void cargar()
        window.addEventListener('focus', cargar)
        const intervalo = window.setInterval(cargar, 60000)
        return () => { vigente = false; window.removeEventListener('focus', cargar); clearInterval(intervalo) }
    }, [userId])

    const titulo =
        pathname === '/control-calidad' ? 'Control de Calidad'
            : pathname === '/reclamaciones' ? 'Reclamaciones'
                : pathname === '/proveedores' ? 'Proveedores'
                    : pathname === '/no-conformidad' ? 'No conformidad'
                        : pathname === '/configuracion' ? 'Configuración'
                        : pathname === '/admin' ? 'Trabajadores'
                        : 'Panel'

    // Pestaña y ficha abierta, leídas de la URL (?tab=…&lote=…)
    const qs = new URLSearchParams(search)
    const pestañas: Record<string, string> = { productos: 'Productos y especificaciones', lotes: 'Lotes y ensayos', historial: 'Historial' }
    const subtitulo = pathname === '/control-calidad' ? pestañas[qs.get('tab') ?? '']
        : pathname === '/proveedores' && qs.get('tab') !== 'proveedores' ? 'Valoración' : undefined
    const ficha = pathname === '/admin' ? (qs.get('nuevo') === '1' ? 'Nuevo trabajador' : qs.get('editar') ? 'Editar trabajador' : null)
        : pathname !== '/control-calidad' ? null
        : qs.get('tab') === 'historial' ? null
        : qs.get('producto') ? (qs.get('producto') === 'nuevo' ? 'Nuevo producto' : 'Editar producto')
            : qs.get('lote') ? (qs.get('lote') === 'nuevo' ? 'Nuevo lote' : 'Ficha del lote') : null
    // El título «Proveedores» lleva siempre a la lista de proveedores
    const inicio = pathname === '/proveedores' ? pathname + '?tab=proveedores' : pathname
    const migas: { texto: string; a: string; onClick?: () => void }[] = fichaAbierta
        ? [{ texto: titulo, a: inicio, onClick: fichaAbierta.volver }, { texto: fichaAbierta.id, a: pathname + '#ficha' }]
        : [{ texto: titulo, a: inicio }, ...(subtitulo ? [{ texto: subtitulo, a: pathname + (qs.get('tab') ? '?tab=' + qs.get('tab') : '') }] : []), ...(ficha ? [{ texto: ficha, a: pathname + search }] : [])]

    if (sesion === undefined) {
        return <div className="flex min-h-screen items-center justify-center bg-[#f4f4f5] text-sm text-[#71717a]">Cargando…</div>
    }
    if (sesion === null) return <Navigate to="/login" replace />
    if (!acceso || acceso.userId !== userId) return <p role="status" className="p-8">Comprobando permisos…</p>

    const nombreUsuario = perfil?.nombre || sesion.user.name || sesion.user.email || 'Usuario'
    const iniciales = nombreUsuario.split(/[\s@.]+/).filter(Boolean).slice(0, 2).map(p => p[0]!.toUpperCase()).join('')
    // Rol tal cual está guardado en Supabase (profiles.rol)
    const rolUsuario = nombreRol(perfil?.rol)

    // Botón de la barra inferior en móvil
    const claseTab = (activo: boolean) => 'relative flex min-w-0 flex-col items-center justify-center gap-1.5 pt-3 pb-2.5 text-[11px] whitespace-nowrap transition before:absolute before:inset-x-0 before:top-0 before:h-0.5 ' + (activo ? 'font-semibold text-[#111111] before:bg-[#111111]' : 'font-medium text-[#71717a] before:bg-transparent')

    const enlaces = (
        <>
                    <p className="px-3 text-[10px] font-bold tracking-[0.2em] text-[#a1a1aa] uppercase">Principal</p>
                    {puede('panel') && (<NavLink to="/" end className={({ isActive }) => 'mt-2 flex items-center gap-2.5 rounded-md px-3 py-2 transition ' + (isActive ? 'bg-[#f4f4f5] font-semibold text-[#111111] [&_svg]:text-[#e1251b]' : 'hover:bg-[#fafafa] hover:text-[#111111]')}>
                        <svg className="size-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round"><path d="M3 3h7v9H3zM14 3h7v5h-7zM14 12h7v9h-7zM3 16h7v5H3z" /></svg>
                        Panel
                    </NavLink>)}
                    {puede('calidad') && (<EnlaceDesplegable ruta="/control-calidad" nombre="Control de Calidad" secciones={seccionesCalidad}
                        icono={<svg className="size-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"><path d="M9 3h6M10 3v6L4.5 18.5A2 2 0 0 0 6.2 21h11.6a2 2 0 0 0 1.7-2.5L14 9V3" /><path d="M7 15h10" /></svg>} />)}

                    <p className="mt-6 px-3 text-[10px] font-bold tracking-[0.2em] text-[#a1a1aa] uppercase">Formularios</p>
                    {puede('reclamaciones') && (<NavLink to="/reclamaciones" className={({ isActive }) => 'mt-2 flex items-center gap-2.5 rounded-md px-3 py-2 transition ' + (isActive ? 'bg-[#f4f4f5] font-semibold text-[#111111] [&_svg]:text-[#e1251b]' : 'hover:bg-[#fafafa] hover:text-[#111111]')}>
                        <svg className="size-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"><path d="M21 12a8 8 0 0 1-11.6 7.1L4 20l1-4.6A8 8 0 1 1 21 12z" /><path d="M12 8v4M12 16h.01" /></svg>
                        Reclamaciones
                    </NavLink>)}
                    {puede('proveedores') && (<EnlaceDesplegable ruta="/proveedores" nombre="Proveedores" secciones={seccionesProveedores}
                        icono={<svg className="size-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"><path d="M1 4h13v11H1zM14 8h4l4 4v3h-8z" /><circle cx="5.5" cy="18" r="2" /><circle cx="17.5" cy="18" r="2" /></svg>} />)}
                    {puede('no_conformidad') && (<NavLink to="/no-conformidad" className={({ isActive }) => 'mt-1 flex items-center gap-2.5 rounded-md px-3 py-2 transition ' + (isActive ? 'bg-[#f4f4f5] font-semibold text-[#111111] [&_svg]:text-[#e1251b]' : 'hover:bg-[#fafafa] hover:text-[#111111]')}>
                        <svg className="size-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"><path d="M10.3 3.9 1.8 18a2 2 0 0 0 1.7 3h17a2 2 0 0 0 1.7-3L13.7 3.9a2 2 0 0 0-3.4 0z" /><path d="M12 9v4M12 17h.01" /></svg>
                        No conformidad
                    </NavLink>)}

                    {perfil?.rol === 'admin' && (
                        <>
                            <p className="mt-6 px-3 text-[10px] font-bold tracking-[0.2em] text-[#a1a1aa] uppercase">Administración</p>
                            <Link to="/configuracion" className="mt-2 block rounded-md px-3 py-2 hover:bg-[#fafafa]">Configuración</Link>
                            <NavLink to="/admin" className={({ isActive }) => 'mt-2 flex items-center gap-2.5 rounded-md px-3 py-2 transition ' + (isActive ? 'bg-[#f4f4f5] font-semibold text-[#111111] [&_svg]:text-[#e1251b]' : 'hover:bg-[#fafafa] hover:text-[#111111]')}>
                                <svg className="size-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"><path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2" /><circle cx="9" cy="7" r="4" /><path d="M22 21v-2a4 4 0 0 0-3-3.9M16 3.1a4 4 0 0 1 0 7.8" /></svg>
                                Trabajadores
                            </NavLink>
                        </>
                    )}
        </>
    )
    const avatar = (tam: string) => sesion.user.avatarUrl
        ? <img src={sesion.user.avatarUrl} alt="" className={tam + ' shrink-0 rounded-full object-cover'} />
        : <span className={tam + ' flex shrink-0 items-center justify-center rounded-full bg-[#111111] text-[11px] font-bold text-white'}>{iniciales}</span>
    const usuario = (
                <MenuUsuario email={sesion.user.email ?? ''} arriba className="border-t border-[#e4e4e7] p-2">
                    <span className="flex items-center gap-2.5 rounded-md px-2 py-1.5 transition hover:bg-[#fafafa]">
                        {avatar('size-8')}
                        <span className="min-w-0 flex-1 leading-tight">
                            <span className="block truncate text-[13px] font-semibold text-[#111111]">{nombreUsuario}</span>
                            {rolUsuario && <span className="block truncate text-[11px] text-[#a1a1aa]">{rolUsuario}</span>}
                        </span>
                        <svg className="size-4 shrink-0 text-[#a1a1aa]" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="m7 15 5 5 5-5M7 9l5-5 5 5" /></svg>
                    </span>
                </MenuUsuario>
    )
    return (
        <div className="flex min-h-screen bg-[#f4f4f5] font-sans text-[#111111] antialiased print:block print:bg-white">
            {/* ---------- MENÚ LATERAL ---------- */}
            <aside className="sticky top-0 hidden h-screen w-64 shrink-0 flex-col border-r border-[#e4e4e7] bg-white text-[#52525b] lg:flex print:hidden">
                <Link to="/" className="flex h-[73px] flex-col justify-center border-b border-[#e4e4e7] bg-white px-5">
                    <img src="/logo.svg" alt="ALCHIBESA Building Chemicals" className="h-9 w-auto self-start" />
                </Link>

                <div className="flex-1 overflow-y-auto px-3 py-5 text-[13px] font-medium">
                    {enlaces}
                </div>

                {usuario}
            </aside>

            {/* ---------- CONTENIDO ---------- */}
            <div className="flex min-w-0 flex-1 flex-col">
                {/* Barra superior */}
                <header className="sticky top-0 z-20 border-b border-[#e4e4e7] bg-white/95 backdrop-blur print:hidden">
                    <div className="flex h-14 items-center gap-2 px-3 sm:px-6 lg:h-[72px] lg:gap-4">
                        {/* Móvil: logo */}
                        <Link to="/" className="mr-auto flex items-center lg:hidden">
                            <img src="/logo.svg" alt="ALCHIBESA Building Chemicals" className="h-8 w-auto" />
                        </Link>
                        <nav aria-label="Ruta" className="hidden min-w-0 items-center text-sm text-[#71717a] lg:flex">
                            {migas.map((m, i) => {
                                const ultima = i === migas.length - 1
                                if (i === 0) return (
                                    <Link key={i} to={m.a} onClick={m.onClick} aria-current={ultima ? 'page' : undefined} className="truncate text-lg font-semibold tracking-tight text-[#111111] transition hover:text-[#e1251b]">{m.texto}</Link>
                                )
                                return (
                                    <span key={i} className="flex items-center">
                                        <span className="mx-2 text-[#d4d4d8]">/</span>
                                        <Link to={m.a} onClick={m.onClick} aria-current={ultima ? 'page' : undefined} className={ultima ? 'font-semibold text-[#111111] transition hover:text-[#e1251b]' : 'rounded transition hover:text-[#e1251b] hover:underline'}>{m.texto}</Link>
                                    </span>
                                )
                            })}
                        </nav>
                        {/* Ordenador: botones de acción de la página (components/EnCabecera) */}
                        {perfil?.rol === 'admin' && <Link to="/configuracion" aria-label="Configuración" className="rounded-md border border-[#e4e4e7] px-3 py-2 text-sm lg:hidden">Permisos</Link>}
                        <div id="acciones-cabecera" className="ml-auto hidden items-center gap-2 lg:flex" />
                        {/* Móvil: trabajadores (solo admin) y cerrar sesión */}
                        {perfil?.rol === 'admin' && (
                            <NavLink to="/admin" aria-label="Trabajadores" title="Trabajadores" className={({ isActive }) => 'flex size-10 items-center justify-center rounded-md border transition lg:hidden ' + (isActive ? 'border-[#111111] text-[#111111]' : 'border-[#e4e4e7] text-[#52525b]')}>
                                <svg className="size-[18px]" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"><path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2" /><circle cx="9" cy="7" r="4" /><path d="M22 21v-2a4 4 0 0 0-3-3.9M16 3.1a4 4 0 0 1 0 7.8" /></svg>
                            </NavLink>
                        )}
                        <MenuUsuario email={sesion.user.email ?? ''} className="lg:hidden">
                            <span className="flex size-10 items-center justify-center" aria-label="Menú de usuario">{avatar('size-9')}</span>
                        </MenuUsuario>
                    </div>
                </header>


                {/* Aquí se pinta la página de cada ruta */}
                <main className="flex-1 px-4 pt-5 pb-[calc(6rem+env(safe-area-inset-bottom))] sm:px-6 sm:pt-6 lg:pb-6 lg:px-8 print:p-0">
                    {acceso.error ? <p role="alert">{acceso.error} <button type="button" onClick={() => window.location.reload()} className="underline">Reintentar</button></p>
                        : (pathname === '/admin' || pathname === '/configuracion') ? (perfil?.rol === 'admin' ? <Outlet context={{ perfil, permisos, setFichaAbierta }} /> : <p role="alert">Solo los administradores pueden acceder a esta sección.</p>)
                        : !SECCIONES.some(s => s.ruta === pathname && puede(s.id)) ? <p role="alert">No tienes permiso para acceder a esta sección. Pide al administrador que revise tu perfil.</p>
                        : pathname === '/' && !puede('calidad') ? <section><h1 className="text-xl font-semibold">Tus secciones</h1><div className="mt-4 flex flex-wrap gap-3">{SECCIONES.filter(s => s.id !== 'panel' && puede(s.id)).map(s => <Link key={s.id} to={s.ruta} className="rounded-md border border-[#e4e4e7] bg-white p-4">{s.label}</Link>)}</div></section>
                        : <Outlet key={userId + ':' + perfil?.rol + ':' + JSON.stringify(permisos)} context={{ perfil, permisos, setFichaAbierta }} />}
                </main>

                {/* Navegación inferior en móvil */}
                <nav aria-label="Navegación principal" className="fixed inset-x-0 bottom-0 z-30 grid grid-cols-5 border-t border-[#e4e4e7] bg-white pb-[env(safe-area-inset-bottom)] lg:hidden print:hidden">
                    {puede('panel') && (<NavLink to="/" end className={({ isActive }) => claseTab(isActive)}>
                        <svg className="size-[18px]" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round"><path d="M3 3h7v9H3zM14 3h7v5h-7zM14 12h7v9h-7zM3 16h7v5H3z" /></svg>
                        Panel
                    </NavLink>)}
                    {puede('calidad') && (<NavLink to="/control-calidad" className={({ isActive }) => claseTab(isActive)}>
                        <svg className="size-[18px]" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"><path d="M9 3h6M10 3v6L4.5 18.5A2 2 0 0 0 6.2 21h11.6a2 2 0 0 0 1.7-2.5L14 9V3" /><path d="M7 15h10" /></svg>
                        Calidad
                    </NavLink>)}
                    {puede('reclamaciones') && (<NavLink to="/reclamaciones" className={({ isActive }) => claseTab(isActive)}>
                        <svg className="size-[18px]" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"><path d="M21 12a8 8 0 0 1-11.6 7.1L4 20l1-4.6A8 8 0 1 1 21 12z" /><path d="M12 8v4M12 16h.01" /></svg>
                        Reclam.
                    </NavLink>)}
                    {puede('proveedores') && (<NavLink to="/proveedores" className={({ isActive }) => claseTab(isActive)}>
                        <svg className="size-[18px]" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"><path d="M1 4h13v11H1zM14 8h4l4 4v3h-8z" /><circle cx="5.5" cy="18" r="2" /><circle cx="17.5" cy="18" r="2" /></svg>
                        Proveed.
                    </NavLink>)}
                    {puede('no_conformidad') && (<NavLink to="/no-conformidad" className={({ isActive }) => claseTab(isActive)}>
                        <svg className="size-[18px]" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"><path d="M10.3 3.9 1.8 18a2 2 0 0 0 1.7 3h17a2 2 0 0 0 1.7-3L13.7 3.9a2 2 0 0 0-3.4 0z" /><path d="M12 9v4M12 17h.01" /></svg>
                        No conf.
                    </NavLink>)}
                </nav>
            </div>
        </div>
    )
}

export default App
