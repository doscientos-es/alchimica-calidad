import { useEffect, useState, type FormEvent } from 'react'
import Toast from '../components/Toast'
import { ConfirmDialog, SearchField, SelectField, TextField } from '@doscientos/ui'
import { useSearchParams } from 'react-router-dom'
import { auth, supabase } from '../lib/auth'
import { Segmentado } from '../components/Segmentado'
import { EnCabeceraSolo } from '../components/EnCabecera'

type Trabajador = { id: string; email: string | null; nombre: string | null; rol: string; activo: boolean; created_at: string }

export function Admin() {
    const [yoId, setYoId] = useState<string | null>(null)
    const [esAdmin, setEsAdmin] = useState<boolean | null>(null)
    const [trabajadores, setTrabajadores] = useState<Trabajador[]>([])
    const [cargando, setCargando] = useState(true)
    const [busqueda, setBusqueda] = useState('')
    const [aviso, setAviso] = useState<{ tipo: 'ok' | 'error'; texto: string } | null>(null)

    // El alta va en su propia «página» (?nuevo=1): sobrevive a recargar y la cabecera la muestra
    const [params, setParams] = useSearchParams()
    const editarId = params.get('editar')
    const formAbierto = params.get('nuevo') === '1' || !!editarId
    const setFormAbierto = (abrir: boolean) => setParams(abrir ? { nuevo: '1' } : {})
    const vacio = { nombre: '', email: '', password: '', rol: 'usuario', activo: true }
    const [nuevo, setNuevo] = useState(vacio)
    const editando = editarId ? trabajadores.find(t => t.id === editarId) : undefined
    const editandoMe = editarId === yoId
    // Al abrir ?editar=<id> (o recargar) se rellenan los campos con los datos del trabajador
    const [cargadoId, setCargadoId] = useState<string | null>(null)
    if (editando && cargadoId !== editando.id) {
        setCargadoId(editando.id)
        setNuevo({ nombre: editando.nombre ?? '', email: editando.email ?? '', password: '', rol: editando.rol, activo: editando.activo })
    }
    const abrirEdicion = (t: Trabajador) => { setAviso(null); setCargadoId(null); setParams({ editar: t.id }) }
    const cerrarForm = () => { setNuevo(vacio); setCargadoId(null); setParams({}) }
    const [guardando, setGuardando] = useState(false)

    const [aEliminar, setAEliminar] = useState<Trabajador | null>(null)
    const [eliminando, setEliminando] = useState(false)

    // Lee los trabajadores de Supabase (la RLS solo deja ver a todos a un admin)
    async function cargar() {
        if (!supabase) return
        const { data, error } = await supabase
            .from('profiles')
            .select('id, email, nombre, rol, activo, created_at')
            .order('created_at')
        if (error) setAviso({ tipo: 'error', texto: 'No se han podido cargar los trabajadores.' })
        else setTrabajadores(data ?? [])
        setCargando(false)
    }

    useEffect(() => {
        if (!auth || !supabase) return
        const sb = supabase
        auth.getSession().then(async s => {
            if (!s) return
            setYoId(s.user.id)
            const { data } = await sb.from('profiles').select('rol').eq('id', s.user.id).maybeSingle()
            const admin = data?.rol === 'admin'
            setEsAdmin(admin)
            if (!admin) { setCargando(false); return }
            const { data: lista, error } = await sb
                .from('profiles')
                .select('id, email, nombre, rol, activo, created_at')
                .order('created_at')
            if (error) setAviso({ tipo: 'error', texto: 'No se han podido cargar los trabajadores.' })
            else setTrabajadores(lista ?? [])
            setCargando(false)
        })
    }, [])

    // Llama a la Edge Function y devuelve el mensaje de error legible, si lo hay
    async function llamarFuncion(body: Record<string, unknown>): Promise<string | null> {
        if (!supabase) return 'Supabase no está configurado.'
        const { error } = await supabase.functions.invoke('gestionar-trabajadores', { body })
        if (!error) return null
        try {
            const res = (error as { context?: Response }).context
            const json = res ? await res.json() : null
            return json?.error ?? 'Ha ocurrido un error.'
        } catch {
            return 'Ha ocurrido un error.'
        }
    }

    async function crear(e: FormEvent) {
        e.preventDefault()
        setGuardando(true)
        setAviso(null)
        const err = editarId
            ? await llamarFuncion({ accion: 'editar', userId: editarId, ...nuevo })
            : await llamarFuncion({ accion: 'crear', ...nuevo })
        setGuardando(false)
        if (err) { setAviso({ tipo: 'error', texto: err }); return }
        setAviso({ tipo: 'ok', texto: `Trabajador ${nuevo.nombre || nuevo.email} ${editarId ? 'actualizado' : 'creado'} correctamente.` })
        cerrarForm()
        cargar()
    }

    async function eliminar() {
        if (!aEliminar) return
        setEliminando(true)
        const err = await llamarFuncion({ accion: 'eliminar', userId: aEliminar.id })
        setEliminando(false)
        if (err) { setAviso({ tipo: 'error', texto: err }); setAEliminar(null); return }
        setAviso({ tipo: 'ok', texto: `Trabajador ${aEliminar.nombre || aEliminar.email} eliminado.` })
        setAEliminar(null)
        if (editarId === aEliminar.id) cerrarForm()
        cargar()
    }

    async function cambiar(t: Trabajador, cambios: Partial<Pick<Trabajador, 'rol' | 'activo'>>) {
        if (!supabase) return
        const { error } = await supabase.from('profiles').update(cambios).eq('id', t.id)
        if (error) setAviso({ tipo: 'error', texto: 'No se ha podido guardar el cambio.' })
        else setTrabajadores(lista => lista.map(x => (x.id === t.id ? { ...x, ...cambios } : x)))
    }

    const visibles = trabajadores.filter(t =>
        ((t.nombre ?? '') + ' ' + (t.email ?? '') + ' ' + t.rol).toLowerCase().includes(busqueda.toLowerCase()),
    )

    if (esAdmin === false) {
        return (
            <div className="mx-auto max-w-xl rounded-md border border-[#e4e4e7] bg-white p-8 text-center">
                <p className="text-lg font-bold">No tienes permiso</p>
                <p className="mt-1 text-sm text-[#71717a]">Solo los administradores pueden gestionar trabajadores.</p>
            </div>
        )
    }

    return (
        <div className="w-full">
            {/* Cabecera */}
            {formAbierto ? (
                <h1 className="sr-only">{editarId ? 'Editar trabajador' : 'Nuevo trabajador'}</h1>
            ) : (
                <div className="hidden">
                    <h1 className="sr-only">Trabajadores</h1>
                    <button type="button" onClick={() => { setFormAbierto(true); setAviso(null) }} className="flex cursor-pointer items-center gap-2 rounded-md bg-[#111111] px-3 py-1.5 text-[13px] font-medium text-white transition hover:bg-[#e1251b]">
                        <svg className="size-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round"><path d="M12 5v14M5 12h14" /></svg>
                        Nuevo trabajador
                    </button>
                </div>
            )}

            <Toast mensaje={aviso?.texto ?? ''} tipo={aviso?.tipo === 'ok' ? 'ok' : 'error'} onClose={() => setAviso(null)} />

            {/* Alta de trabajador */}
            {formAbierto && (
                <form onSubmit={crear} className="overflow-hidden rounded-md border border-[#e4e4e7] bg-white">
                    <div className="border-b border-[#e4e4e7] px-5 py-3">
                        <h2 className="text-[13px] font-semibold">Datos de acceso</h2>
                    </div>
                    <div className="grid gap-x-6 gap-y-5 p-5 sm:grid-cols-2">
                        <TextField label="Nombre completo" placeholder="Ej.: Marta Puig Soler" value={nuevo.nombre} onChange={v => setNuevo({ ...nuevo, nombre: v })} />
                        <TextField label="Email" type="email" required placeholder="nombre@alchibesa.com" autoComplete="off" value={nuevo.email} onChange={v => setNuevo({ ...nuevo, email: v })} />
                        <TextField label={editarId ? 'Nueva contraseña' : 'Contraseña inicial'} type="password" required={!editarId} minLength={8} autoComplete="new-password" placeholder={editarId ? 'Déjala vacía para no cambiarla' : 'Mínimo 8 caracteres'} description={editarId ? 'Solo si quieres cambiarla. Mínimo 8 caracteres.' : 'La persona podrá cambiarla después.'} value={nuevo.password} onChange={v => setNuevo({ ...nuevo, password: v })} />
                        <div className="sm:hidden"><Segmentado label="Rol" opciones={[{ id: 'usuario', label: 'Usuario' }, { id: 'admin', label: 'Admin' }]} valor={nuevo.rol} onChange={k => setNuevo({ ...nuevo, rol: k })} deshabilitado={editandoMe} descripcion={editandoMe ? 'No puedes cambiar tu propio rol.' : undefined} /></div>
                        <SelectField className="max-sm:hidden" label="Rol" items={[{ id: 'usuario', label: 'Usuario' }, { id: 'admin', label: 'Admin' }]} getItemKey={i => i.id} getItemLabel={i => i.label}
                            isDisabled={editandoMe} description={editandoMe ? 'No puedes cambiar tu propio rol.' : undefined}
                            value={nuevo.rol} onChange={k => k !== null && setNuevo({ ...nuevo, rol: String(k) })} />
                        {editarId && (<>
                            <div className="sm:hidden"><Segmentado label="Acceso" opciones={[{ id: 'si', label: 'Activo' }, { id: 'no', label: 'Desactivado' }]} valor={nuevo.activo ? 'si' : 'no'} onChange={k => setNuevo({ ...nuevo, activo: k === 'si' })} deshabilitado={editandoMe} descripcion={editandoMe ? 'No puedes desactivarte a ti mismo.' : 'Desactivado: no puede entrar en la aplicación.'} /></div>
                            <SelectField className="max-sm:hidden" label="Acceso" items={[{ id: 'si', label: 'Activo' }, { id: 'no', label: 'Desactivado' }]} getItemKey={i => i.id} getItemLabel={i => i.label}
                                isDisabled={editandoMe} description={editandoMe ? 'No puedes desactivarte a ti mismo.' : 'Desactivado: no puede entrar en la aplicación.'}
                                value={nuevo.activo ? 'si' : 'no'} onChange={k => k !== null && setNuevo({ ...nuevo, activo: k === 'si' })} />
                        </>)}
                    </div>
                    <div className="barra-acciones max-sm:[&>button]:min-h-11 max-sm:[&>button]:grow max-sm:[&>button]:basis-[calc(50%-0.375rem)] max-sm:[&>button]:justify-center max-sm:[&>button]:text-[14px] max-sm:[&>button]:mr-0 sticky bottom-[calc(4rem+env(safe-area-inset-bottom))] lg:bottom-0 flex flex-wrap items-center justify-end gap-2 border-t border-[#e4e4e7] bg-white/95 px-5 py-3 backdrop-blur">
                        <p className="mr-auto text-xs text-[#71717a] max-sm:hidden">{editarId ? 'Obligatorio: email.' : 'Obligatorios: email y contraseña inicial.'}</p>
                        {editando && !editandoMe && (
                            <button type="button" onClick={() => setAEliminar(editando)} className="cursor-pointer rounded-md border border-[#e4e4e7] bg-white px-3 py-1.5 text-[13px] font-medium text-[#e1251b] sm:hidden">Eliminar</button>
                        )}
                        <button type="button" onClick={cerrarForm} className="cursor-pointer rounded-md border border-[#e4e4e7] bg-white px-3 py-1.5 text-[13px] font-medium transition hover:border-[#111111]">Cancelar</button>
                        <button type="submit" disabled={guardando} className="cursor-pointer rounded-md bg-[#111111] px-3 py-1.5 text-[13px] font-medium text-white transition hover:bg-[#e1251b] disabled:opacity-50">{guardando ? 'Guardando…' : editarId ? 'Guardar cambios' : 'Crear trabajador'}</button>
                    </div>
                </form>
            )}

            {/* Lista */}
            {!formAbierto && <EnCabeceraSolo>
                    <button type="button" onClick={() => { setFormAbierto(true); setAviso(null) }} className="flex cursor-pointer items-center gap-2 rounded-md bg-[#111111] px-3 py-1.5 text-[13px] font-medium text-white transition hover:bg-[#e1251b]">
                        <svg className="size-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round"><path d="M12 5v14M5 12h14" /></svg>
                        Nuevo trabajador
                    </button>
            </EnCabeceraSolo>}
            {/* Móvil: lista de trabajadores */}
            {!formAbierto && (
                <div className="sm:hidden">
                    <h1 className="sr-only">Trabajadores</h1>
                    <div className="flex items-center gap-2">
                        <SearchField aria-label="Buscar trabajador" placeholder="Buscar trabajador…" value={busqueda} onChange={setBusqueda} className="min-w-0 flex-1" />
                        <button type="button" aria-label="Nuevo trabajador" onClick={() => { setFormAbierto(true); setAviso(null) }} className="flex size-10 shrink-0 cursor-pointer items-center justify-center rounded-lg bg-[#111111] text-white">
                            <svg className="size-[18px]" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round"><path d="M12 5v14M5 12h14" /></svg>
                        </button>
                    </div>
                    {cargando ? (
                        <div className="mt-4 space-y-2">{[0, 1, 2].map(i => <div key={i} className="h-16 animate-pulse rounded-xl bg-white" />)}</div>
                    ) : !visibles.length ? (
                        <p className="mt-10 text-center text-[13px] text-[#71717a]">Ningún trabajador coincide con la búsqueda.</p>
                    ) : (
                        <ul className="mt-4 divide-y divide-[#f4f4f5] overflow-hidden rounded-xl border border-[#e4e4e7] bg-white">
                            {visibles.map(t => {
                                const nombre = t.nombre || t.email || 'Sin nombre'
                                const iniciales = nombre.split(/[\s@.]+/).filter(Boolean).slice(0, 2).map(p => p[0]!.toUpperCase()).join('')
                                return (
                                    <li key={t.id}>
                                        <button type="button" onClick={() => abrirEdicion(t)} className="flex w-full cursor-pointer items-center gap-3 px-4 py-3.5 text-left active:bg-[#fafafa]">
                                            <span className={'flex size-10 shrink-0 items-center justify-center rounded-full text-xs font-bold ' + (t.activo ? 'bg-[#111111] text-white' : 'bg-[#e4e4e7] text-[#71717a]')}>{iniciales}</span>
                                            <span className="min-w-0 flex-1">
                                                <span className="block truncate text-[15px] font-semibold">{nombre}{t.id === yoId && <span className="ml-1.5 text-xs font-normal text-[#71717a]">(tú)</span>}</span>
                                                {t.nombre && <span className="block truncate text-xs text-[#71717a]">{t.email}</span>}
                                                <span className="mt-1.5 flex items-center gap-1.5">
                                                    <span className={'rounded-full px-2 py-0.5 text-[11px] font-medium ' + (t.rol === 'admin' ? 'bg-[#111111] text-white' : 'bg-[#f4f4f5] text-[#52525b]')}>{t.rol === 'admin' ? 'Admin' : 'Usuario'}</span>
                                                    <span className={'rounded-full px-2 py-0.5 text-[11px] font-medium ' + (t.activo ? 'bg-[#e8f5ec] text-[#166534]' : 'bg-[#f4f4f5] text-[#71717a]')}>{t.activo ? 'Activo' : 'Desactivado'}</span>
                                                </span>
                                            </span>
                                            <svg className="size-4 shrink-0 text-[#d4d4d8]" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="m9 18 6-6-6-6" /></svg>
                                        </button>
                                    </li>
                                )
                            })}
                        </ul>
                    )}
                </div>
            )}
            {!formAbierto && <section className="max-sm:hidden mt-6 lg:mt-0 overflow-hidden rounded-md border border-[#e4e4e7] bg-white">
                <div className="flex flex-wrap items-center gap-3 border-b border-[#e4e4e7] px-5 py-3">
                    <h2 className="text-[13px] font-semibold">Usuarios</h2>
                    <SearchField aria-label="Buscar trabajador" placeholder="Buscar por nombre, email o rol…" value={busqueda} onChange={setBusqueda} className="ml-auto w-full sm:w-72" />
                </div>
                <div className="overflow-x-auto">
                    <table className="tabla-movil w-full min-w-[720px] text-left text-[13px]">
                        <thead className="bg-[#fafafa] text-xs font-semibold tracking-wide text-[#71717a] uppercase">
                            <tr>
                                <th className="px-5 py-2.5">Trabajador</th>
                                <th className="px-5 py-2.5">Rol</th>
                                <th className="px-5 py-2.5">Estado</th>
                                <th className="px-5 py-2.5">Alta</th>
                                <th className="px-5 py-2.5 text-right">Acciones</th>
                            </tr>
                        </thead>
                        <tbody className="divide-y divide-[#f4f4f5]">
                            {cargando && (
                                [0, 1, 2].map(i => (
                                    <tr key={i} aria-hidden="true">{[40, 20, 16, 16, 16].map((w, j) => <td key={j} className="px-5 py-3"><span className="block h-3.5 animate-pulse rounded bg-[#f4f4f5]" style={{ width: w * 4 }} /></td>)}</tr>
                                ))
                            )}
                            {!cargando && !visibles.length && (
                                <tr><td colSpan={5} className="px-5 py-12 text-center"><p className="font-medium">Ningún trabajador coincide con la búsqueda.</p><button type="button" onClick={() => setBusqueda('')} className="mt-2 cursor-pointer text-[13px] text-[#e1251b] hover:underline">Limpiar búsqueda</button></td></tr>
                            )}
                            {visibles.map(t => {
                                const soyYo = t.id === yoId
                                const nombre = t.nombre || t.email || 'Sin nombre'
                                const iniciales = nombre.split(/[\s@.]+/).filter(Boolean).slice(0, 2).map(p => p[0]!.toUpperCase()).join('')
                                return (
                                    <tr key={t.id} className="transition hover:bg-[#fafafa]">
                                        <td data-m="titulo" className="px-5 py-2.5">
                                            <div className="flex items-center gap-3">
                                                <span className="flex size-8 shrink-0 items-center justify-center rounded-full bg-[#111111] text-[11px] font-bold text-white">{iniciales}</span>
                                                <div className="min-w-0 leading-tight">
                                                    <p className="truncate font-semibold">{nombre}{soyYo && <span className="ml-2 text-xs font-normal text-[#71717a]">(tú)</span>}</p>
                                                    {t.nombre && <p className="truncate text-xs text-[#71717a]">{t.email}</p>}
                                                </div>
                                            </div>
                                        </td>
                                        <td data-m="meta" className="px-5 py-2.5">
                                            <SelectField aria-label={`Rol de ${nombre}`} className="w-32" isDisabled={soyYo}
                                                items={[{ id: 'usuario', label: 'Usuario' }, { id: 'admin', label: 'Admin' }]} getItemKey={i => i.id} getItemLabel={i => i.label}
                                                value={t.rol} onChange={k => k !== null && k !== t.rol && cambiar(t, { rol: String(k) })} />
                                        </td>
                                        <td data-m="estado" className="px-5 py-2.5">
                                            <button
                                                type="button"
                                                disabled={soyYo}
                                                onClick={() => cambiar(t, { activo: !t.activo })}
                                                title={soyYo ? 'No puedes desactivarte a ti mismo' : t.activo ? 'Desactivar acceso' : 'Activar acceso'}
                                                className={'cursor-pointer rounded-full px-2 py-0.5 text-xs font-medium transition disabled:cursor-default ' + (t.activo ? 'bg-[#e8f5ec] text-[#166534]' : 'bg-[#f4f4f5] text-[#52525b]')}
                                            >
                                                {t.activo ? 'Activo' : 'Desactivado'}
                                            </button>
                                        </td>
                                        <td data-m="meta" className="px-5 py-2.5 text-[#71717a]">{new Date(t.created_at).toLocaleDateString('es-ES')}</td>
                                        <td data-m="acciones" className="space-x-2 px-5 py-2.5 text-right whitespace-nowrap">
                                            <button type="button" onClick={() => abrirEdicion(t)} className="cursor-pointer rounded-md border border-[#e4e4e7] px-3 py-1.5 text-xs font-semibold transition hover:border-[#111111]">Editar</button>
                                            <button
                                                type="button"
                                                disabled={soyYo}
                                                onClick={() => setAEliminar(t)}
                                                className="cursor-pointer rounded-md border border-[#e4e4e7] px-3 py-1.5 text-xs font-semibold text-[#e1251b] transition hover:border-[#e1251b] hover:bg-[#fde9e8] disabled:cursor-not-allowed disabled:opacity-40"
                                            >
                                                Eliminar
                                            </button>
                                        </td>
                                    </tr>
                                )
                            })}
                        </tbody>
                    </table>
                </div>
            </section>}

            {/* Confirmación de borrado */}
            <ConfirmDialog
                open={aEliminar !== null}
                onOpenChange={o => { if (!o && !eliminando) setAEliminar(null) }}
                title={`¿Eliminar a ${aEliminar?.nombre || aEliminar?.email || 'este trabajador'}?`}
                description={`${aEliminar?.nombre || aEliminar?.email || 'Esta persona'} perderá el acceso a la aplicación. Esta acción no se puede deshacer.`}
                confirmLabel="Eliminar trabajador"
                cancelLabel="Cancelar"
                destructive
                isPending={eliminando}
                pendingLabel="Eliminando…"
                onConfirm={eliminar}
            />
        </div>
    )
}
