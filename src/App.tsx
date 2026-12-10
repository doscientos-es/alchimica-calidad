import { useEffect, useState } from 'react'
import { Link, Navigate, NavLink, Outlet, useLocation } from 'react-router-dom'
import type { AuthSession } from '@doscientos/auth-core'
import { auth, supabase } from './lib/auth'

function App() {
    const { pathname, search } = useLocation()

    // Menú deslizante en móvil: se cierra al cambiar de página
    const [menuAbierto, setMenuAbierto] = useState(false)
    useEffect(() => { setMenuAbierto(false) }, [pathname, search])
    useEffect(() => {
        document.body.style.overflow = menuAbierto ? 'hidden' : ''
        return () => { document.body.style.overflow = '' }
    }, [menuAbierto])

    // Sesión de Supabase: undefined = comprobando, null = sin sesión
    const [sesion, setSesion] = useState<AuthSession | null | undefined>(auth ? undefined : null)
    useEffect(() => {
        if (!auth) return
        auth.getSession().then(setSesion).catch(() => setSesion(null))
        return auth.onAuthStateChange(setSesion)
    }, [])

    // Rol y nombre del usuario (tabla profiles de Supabase)
    const [perfil, setPerfil] = useState<{ rol: string; nombre: string | null } | null>(null)
    const userId = sesion?.user.id
    useEffect(() => {
        if (!supabase || !userId) return
        supabase.from('profiles').select('rol, nombre').eq('id', userId).maybeSingle()
            .then(({ data }) => setPerfil(data))
    }, [userId])

    const titulo =
        pathname === '/control-calidad' ? 'Control de Calidad'
            : pathname === '/reclamaciones' ? 'Reclamaciones'
                : pathname === '/proveedores' ? 'Proveedores'
                    : pathname === '/no-conformidad' ? 'No conformidad'
                        : pathname === '/admin' ? 'Trabajadores'
                        : 'Panel'

    // Pestaña y ficha de Control de Calidad, leídas de la URL (?tab=…&lote=…)
    const qs = new URLSearchParams(search)
    const pestañas: Record<string, string> = { productos: 'Productos y especificaciones', lotes: 'Lotes y ensayos', informes: 'Informes y datos' }
    const subtitulo = pathname === '/control-calidad' ? pestañas[qs.get('tab') ?? ''] : undefined
    const ficha = pathname === '/admin' ? (qs.get('nuevo') === '1' ? 'Nuevo trabajador' : qs.get('editar') ? 'Editar trabajador' : null)
        : pathname !== '/control-calidad' ? null
        : qs.get('producto') ? (qs.get('producto') === 'nuevo' ? 'Nuevo producto' : 'Editar producto')
            : qs.get('lote') ? (qs.get('lote') === 'nuevo' ? 'Nuevo lote' : 'Ficha del lote') : null
    const migas = [{ texto: titulo, a: pathname }, ...(subtitulo ? [{ texto: subtitulo, a: `${pathname}?tab=${qs.get('tab')}` }] : []), ...(ficha ? [{ texto: ficha, a: pathname + search }] : [])]

    if (sesion === undefined) {
        return <div className="flex min-h-screen items-center justify-center bg-[#f4f4f5] text-sm text-[#71717a]">Cargando…</div>
    }
    if (sesion === null) return <Navigate to="/login" replace />

    const nombreUsuario = perfil?.nombre || sesion.user.name || sesion.user.email || 'Usuario'
    const iniciales = nombreUsuario.split(/[\s@.]+/).filter(Boolean).slice(0, 2).map(p => p[0]!.toUpperCase()).join('')
    // Rol tal cual está guardado en Supabase (profiles.rol)
    const rolUsuario = perfil?.rol ? perfil.rol.charAt(0).toUpperCase() + perfil.rol.slice(1) : ''

    const enlaces = (
        <>
                    <p className="px-3 text-[10px] font-bold tracking-[0.2em] text-[#a1a1aa] uppercase">Principal</p>
                    <NavLink to="/" end className={({ isActive }) => 'mt-2 flex items-center gap-2.5 rounded-md px-3 py-2 transition ' + (isActive ? 'bg-[#f4f4f5] font-semibold text-[#111111] [&_svg]:text-[#e1251b]' : 'hover:bg-[#fafafa] hover:text-[#111111]')}>
                        <svg className="size-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"><path d="M3 3h7v9H3zM14 3h7v5h-7zM14 12h7v9h-7zM3 16h7v5H3z" /></svg>
                        Panel
                    </NavLink>
                    <NavLink to="/control-calidad" className={({ isActive }) => 'mt-1 flex items-center gap-2.5 rounded-md px-3 py-2 transition ' + (isActive ? 'bg-[#f4f4f5] font-semibold text-[#111111] [&_svg]:text-[#e1251b]' : 'hover:bg-[#fafafa] hover:text-[#111111]')}>
                        <svg className="size-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"><path d="M9 3h6M10 3v6L4.5 18.5A2 2 0 0 0 6.2 21h11.6a2 2 0 0 0 1.7-2.5L14 9V3" /><path d="M7 15h10" /></svg>
                        Control de Calidad
                    </NavLink>

                    <p className="mt-6 px-3 text-[10px] font-bold tracking-[0.2em] text-[#a1a1aa] uppercase">Formularios</p>
                    <NavLink to="/reclamaciones" className={({ isActive }) => 'mt-2 flex items-center gap-2.5 rounded-md px-3 py-2 transition ' + (isActive ? 'bg-[#f4f4f5] font-semibold text-[#111111] [&_svg]:text-[#e1251b]' : 'hover:bg-[#fafafa] hover:text-[#111111]')}>
                        <svg className="size-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"><path d="M21 12a8 8 0 0 1-11.6 7.1L4 20l1-4.6A8 8 0 1 1 21 12z" /><path d="M12 8v4M12 16h.01" /></svg>
                        Reclamaciones
                    </NavLink>
                    <NavLink to="/proveedores" className={({ isActive }) => 'mt-1 flex items-center gap-2.5 rounded-md px-3 py-2 transition ' + (isActive ? 'bg-[#f4f4f5] font-semibold text-[#111111] [&_svg]:text-[#e1251b]' : 'hover:bg-[#fafafa] hover:text-[#111111]')}>
                        <svg className="size-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"><path d="M1 4h13v11H1zM14 8h4l4 4v3h-8z" /><circle cx="5.5" cy="18" r="2" /><circle cx="17.5" cy="18" r="2" /></svg>
                        Proveedores
                    </NavLink>
                    <NavLink to="/no-conformidad" className={({ isActive }) => 'mt-1 flex items-center gap-2.5 rounded-md px-3 py-2 transition ' + (isActive ? 'bg-[#f4f4f5] font-semibold text-[#111111] [&_svg]:text-[#e1251b]' : 'hover:bg-[#fafafa] hover:text-[#111111]')}>
                        <svg className="size-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"><path d="M10.3 3.9 1.8 18a2 2 0 0 0 1.7 3h17a2 2 0 0 0 1.7-3L13.7 3.9a2 2 0 0 0-3.4 0z" /><path d="M12 9v4M12 17h.01" /></svg>
                        No conformidad
                    </NavLink>

                    {perfil?.rol === 'admin' && (
                        <>
                            <p className="mt-6 px-3 text-[10px] font-bold tracking-[0.2em] text-[#a1a1aa] uppercase">Administración</p>
                            <NavLink to="/admin" className={({ isActive }) => 'mt-2 flex items-center gap-2.5 rounded-md px-3 py-2 transition ' + (isActive ? 'bg-[#f4f4f5] font-semibold text-[#111111] [&_svg]:text-[#e1251b]' : 'hover:bg-[#fafafa] hover:text-[#111111]')}>
                                <svg className="size-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"><path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2" /><circle cx="9" cy="7" r="4" /><path d="M22 21v-2a4 4 0 0 0-3-3.9M16 3.1a4 4 0 0 1 0 7.8" /></svg>
                                Trabajadores
                            </NavLink>
                        </>
                    )}
        </>
    )
    const usuario = (
                <div className="flex items-center gap-2.5 border-t border-[#e4e4e7] px-4 py-3">
                    {sesion.user.avatarUrl ? (
                        <img src={sesion.user.avatarUrl} alt="" className="size-8 shrink-0 rounded-full object-cover" />
                    ) : (
                        <span className="flex size-8 shrink-0 items-center justify-center rounded-full bg-[#111111] text-[11px] font-bold text-white">{iniciales}</span>
                    )}
                    <div className="min-w-0 flex-1 leading-tight">
                        <p className="truncate text-[13px] font-semibold text-[#111111]" title={sesion.user.email ?? ''}>{nombreUsuario}</p>
                        {rolUsuario && <p className="truncate text-[11px] text-[#a1a1aa]">{rolUsuario}</p>}
                    </div>
                    <button type="button" onClick={() => auth?.signOut()} title="Cerrar sesión" aria-label="Cerrar sesión" className="shrink-0 cursor-pointer rounded-md p-1.5 text-[#a1a1aa] transition hover:bg-[#fde9e8] hover:text-[#e1251b]">
                        <svg className="size-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"><path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4M16 17l5-5-5-5M21 12H9" /></svg>
                    </button>
                </div>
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
                        {/* Móvil: botón de menú y título de la página */}
                        <button type="button" onClick={() => setMenuAbierto(true)} aria-label="Abrir menú" className="-ml-1 flex size-10 shrink-0 cursor-pointer items-center justify-center rounded-md text-[#111111] active:bg-[#f4f4f5] lg:hidden">
                            <svg className="size-5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round"><path d="M4 6h16M4 12h16M4 18h16" /></svg>
                        </button>
                        <div className="min-w-0 flex-1 leading-tight lg:hidden">
                            <p className="truncate text-[15px] font-semibold">{ficha ?? titulo}</p>
                            {(ficha || subtitulo) && <p className="truncate text-[11px] text-[#71717a]">{ficha ? titulo : subtitulo}</p>}
                        </div>
                        <nav aria-label="Ruta" className="hidden items-center text-sm text-[#71717a] lg:flex">
                            <Link to="/" className="rounded transition hover:text-[#e1251b] hover:underline">Calidad</Link>
                            {migas.map((m, i) => {
                                const ultima = i === migas.length - 1
                                return (
                                    <span key={m.a} className="flex items-center">
                                        <span className="mx-2 text-[#d4d4d8]">/</span>
                                        <Link to={m.a} aria-current={ultima ? 'page' : undefined} className={ultima ? 'font-semibold text-[#111111] transition hover:text-[#e1251b]' : 'rounded transition hover:text-[#e1251b] hover:underline'}>{m.texto}</Link>
                                    </span>
                                )
                            })}
                        </nav>
                        <Link to="/control-calidad?nuevo=lote" aria-label="Nuevo lote" className="flex shrink-0 items-center gap-1.5 rounded-md bg-[#111111] px-3 py-2 text-sm font-semibold whitespace-nowrap text-white transition hover:bg-[#e1251b] sm:gap-2 sm:px-4 sm:py-2.5 lg:ml-auto">
                            <svg className="size-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round"><path d="M12 5v14M5 12h14" /></svg>
                            <span className="hidden sm:inline">Nuevo lote</span><span className="sm:hidden">Lote</span>
                        </Link>
                    </div>
                </header>

                {/* Menú deslizante en móvil */}
                <div className={'fixed inset-0 z-40 lg:hidden print:hidden ' + (menuAbierto ? '' : 'pointer-events-none')} aria-hidden={!menuAbierto}>
                    <div onClick={() => setMenuAbierto(false)} className={'absolute inset-0 bg-black/40 transition-opacity duration-200 ' + (menuAbierto ? 'opacity-100' : 'opacity-0')} />
                    <aside className={'absolute inset-y-0 left-0 flex w-[82%] max-w-[300px] flex-col bg-white text-[#52525b] shadow-xl transition-transform duration-200 ' + (menuAbierto ? 'translate-x-0' : '-translate-x-full')}>
                        <div className="flex h-14 items-center justify-between border-b border-[#e4e4e7] pr-2 pl-5">
                            <img src="/logo.svg" alt="ALCHIBESA Building Chemicals" className="h-7 w-auto" />
                            <button type="button" onClick={() => setMenuAbierto(false)} aria-label="Cerrar menú" className="flex size-10 cursor-pointer items-center justify-center rounded-md text-[#71717a] active:bg-[#f4f4f5]">
                                <svg className="size-5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round"><path d="M6 6l12 12M18 6 6 18" /></svg>
                            </button>
                        </div>
                        <div className="flex-1 overflow-y-auto px-3 py-5 text-[15px] font-medium [&_a]:py-3">
                            {enlaces}
                        </div>
                        <div className="pb-[env(safe-area-inset-bottom)]">{usuario}</div>
                    </aside>
                </div>

                {/* Aquí se pinta la página de cada ruta */}
                <main className="flex-1 px-4 py-5 sm:px-6 sm:py-6 lg:px-8 print:p-0">
                    <Outlet context={{ perfil }} />
                </main>
            </div>
        </div>
    )
}

export default App
