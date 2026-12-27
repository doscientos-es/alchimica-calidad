import { tienePermiso } from '../lib/permisos'
import { useEffect, useState } from 'react'
import Toast from '../components/Toast'
import { Link, useLocation, useOutletContext, useSearchParams } from 'react-router-dom'
import { AutocompleteCombobox, ConfirmDialog, Input, SearchField, SelectField, TextareaField, TextField } from '@doscientos/ui'
import { supabase } from '../lib/auth'
import { claseEstado, fechaCorta, hoy, mensajeError, siguienteNumero, vacioANull, type ContextoApp } from '../lib/datos'
import { Segmentado } from '../components/Segmentado'
import { EnCabeceraSolo } from '../components/EnCabecera'

type Fila = {
    id: string; numero: string; fecha_apertura: string | null; area: string | null; origen: string | null
    eficaz: boolean | null; calidad_fecha: string | null; reclamaciones: { numero: string } | null; acciones_correctoras: { count: number }[]
    lotes: { numero: string } | null; productos: { nombre: string } | null
}
// Lote y producto de los que procede la NC (si se abrió al rechazar o bloquear un lote)
type Origen = { loteId: string | null; productoId: string | null; lote: string | null; producto: string | null }
type Accion = { descripcion: string; responsable: string; fecha_limite: string }
type Ficha = {
    id: string | null
    numero: string; fecha_apertura: string; area: string; reclamacion_id: string; origen: string; descripcion: string; causa_raiz: string
    acciones: Accion[]
    fecha_verificacion: string; eficaz: boolean | null; evidencias: string
    area_nombre: string | null; area_fecha: string | null; calidad_nombre: string | null; calidad_fecha: string | null
    vinculo: Origen | null
}

const AREAS = ['Fabricación / Planta', 'Laboratorio / Calidad', 'Logística / Almacén', 'Compras / Proveedores', 'I+D / Diseño']
const ORIGENES = ['Autocontrol interno', 'Reclamación de cliente', 'Auditoría interna / externa', 'Incidencia de proveedor']
const accionVacia = (): Accion => ({ descripcion: '', responsable: '', fecha_limite: '' })

const fichaVacia = (numero = ''): Ficha => ({
    id: null, numero, fecha_apertura: hoy(), area: AREAS[0], reclamacion_id: '', origen: '', descripcion: '', causa_raiz: '',
    acciones: [accionVacia()], fecha_verificacion: '', eficaz: null, evidencias: '',
    area_nombre: null, area_fecha: null, calidad_nombre: null, calidad_fecha: null, vinculo: null,
})

/** Abierta → con acciones: En seguimiento → eficaz y conformidad de Calidad: Cerrada */
const estadoDe = (eficaz: boolean | null, calidadFecha: string | null, numAcciones: number) =>
    eficaz === true && calidadFecha ? 'Cerrada' : numAcciones > 0 ? 'En seguimiento' : 'Abierta'

export function InformeNoConformidad() {
    const { perfil, permisos, setFichaAbierta } = useOutletContext<ContextoApp>()
    const esAdmin = perfil?.rol === 'admin'
    const puede = (accion: 'crear' | 'editar' | 'aprobar') => tienePermiso(perfil, permisos, 'no_conformidad', accion)
    const [filas, setFilas] = useState<Fila[] | null>(null)
    const [usuarios, setUsuarios] = useState<string[]>([])
    const [reclamaciones, setReclamaciones] = useState<{ id: string; numero: string; cliente: string | null }[]>([])
    const [busqueda, setBusqueda] = useState('')
    const [ficha, setFicha] = useState<Ficha | null>(null)
    const [guardando, setGuardando] = useState(false)
    const [error, setError] = useState('')
    const [aviso, setAviso] = useState('')
    const [confirmarBorrado, setConfirmarBorrado] = useState(false)
    const [errores, setErrores] = useState<Record<string, string>>({})
    const [params, setParams] = useSearchParams()
    const idUrl = params.get('id')

    const consultaLista = () => supabase!
        .from('no_conformidades')
        .select('id, numero, fecha_apertura, area, origen, eficaz, calidad_fecha, reclamaciones(numero), acciones_correctoras(count), lotes(numero), productos(nombre)')
        .order('created_at', { ascending: false })

    const cargarLista = async () => {
        if (!supabase) return
        const { data, error } = await consultaLista()
        if (error) setError(mensajeError(error))
        setFilas((data ?? []) as unknown as Fila[])
    }

    useEffect(() => {
        if (!supabase) return
        consultaLista().then(({ data, error }) => {
            if (error) setError(mensajeError(error))
            setFilas((data ?? []) as unknown as Fila[])
        })
        supabase.from('reclamaciones').select('id, numero, cliente').order('created_at', { ascending: false })
            .then(({ data }) => setReclamaciones(data ?? []))
        // Usuarios de la app, para elegir el responsable de cada acción
        supabase.rpc('usuarios_app').then(({ data }) => setUsuarios(((data ?? []) as { nombre: string }[]).map(u => u.nombre)))
    }, [])
    // Opciones del responsable: se escribe y se filtra la lista de usuarios
    const opcionesUsuarios = usuarios.map(n => ({ id: n }))

    const nueva = async () => {
        if (!puede('crear')) return
        setError(''); setAviso(''); setErrores({})
        if (idUrl) setParams({})
        setFicha(fichaVacia(await siguienteNumero('no_conformidades', 'numero', 'NC')))
    }

    const abrir = async (id: string) => {
        if (!supabase) return
        setError(''); setAviso('')
        const { data, error } = await supabase.from('no_conformidades').select('*, acciones_correctoras(*), lotes(numero), productos(nombre, codigo)').eq('id', id).single()
        if (error || !data) { setError(mensajeError(error)); setParams({}); return }
        if (params.get('id') !== id) setParams({ id })
        setErrores({})
        const texto = (v: unknown) => (v === null || v === undefined ? '' : String(v))
        const acciones = ((data.acciones_correctoras ?? []) as { descripcion: string; responsable: string | null; fecha_limite: string | null; orden: number }[])
            .sort((a, b) => a.orden - b.orden)
            .map(a => ({ descripcion: a.descripcion, responsable: texto(a.responsable), fecha_limite: texto(a.fecha_limite) }))
        setFicha({
            id: data.id, numero: data.numero, fecha_apertura: texto(data.fecha_apertura), area: texto(data.area), reclamacion_id: texto(data.reclamacion_id),
            origen: texto(data.origen), descripcion: texto(data.descripcion), causa_raiz: texto(data.causa_raiz),
            acciones: acciones.length ? acciones : [accionVacia()],
            fecha_verificacion: texto(data.fecha_verificacion), eficaz: data.eficaz, evidencias: texto(data.evidencias),
            area_nombre: data.area_nombre, area_fecha: data.area_fecha, calidad_nombre: data.calidad_nombre, calidad_fecha: data.calidad_fecha,
            vinculo: data.lote_id || data.producto_id ? {
                loteId: data.lote_id, productoId: data.producto_id, lote: data.lotes?.numero ?? null,
                producto: data.productos ? data.productos.nombre + (data.productos.codigo ? ` (${data.productos.codigo})` : '') : null,
            } : null,
        })
    }

    // Abre la ficha indicada en ?id= (también con atrás/adelante del navegador)
    useEffect(() => {
        if (idUrl && ficha?.id !== idUrl) Promise.resolve().then(() => abrir(idUrl))
    }, [idUrl]) // eslint-disable-line react-hooks/exhaustive-deps

    // ?lote=…: viene de guardar un lote Rechazado o Bloqueado → ficha nueva ligada a ese lote y su producto
    const loteUrl = params.get('lote')
    const estadoNav = useLocation().state as { descripcion?: string } | null
    useEffect(() => {
        if (!loteUrl || !supabase) return
        Promise.all([
            supabase.from('lotes').select('numero, decision, producto_id, productos(nombre, codigo)').eq('id', loteUrl).single(),
            siguienteNumero('no_conformidades', 'numero', 'NC'),
        ]).then(([{ data, error }, numero]) => {
            if (error || !data) { setError(mensajeError(error)); setParams({}); return }
            const prod = data.productos as unknown as { nombre: string; codigo: string | null } | null
            const producto = prod ? prod.nombre + (prod.codigo ? ` (${prod.codigo})` : '') : null
            setError(''); setErrores({})
            setAviso(`Lote ${data.numero} guardado como ${data.decision.toLowerCase()}. Completa la no conformidad.`)
            setFicha({
                ...fichaVacia(numero), area: 'Laboratorio / Calidad', origen: 'Autocontrol interno',
                descripcion: estadoNav?.descripcion ?? `Lote ${data.numero} de ${producto ?? 'producto'} ${data.decision.toLowerCase()} en control de calidad.`,
                vinculo: { loteId: loteUrl, productoId: data.producto_id, lote: data.numero, producto },
            })
        })
    }, [loteUrl]) // eslint-disable-line react-hooks/exhaustive-deps

    const campo = (k: keyof Ficha) => (v: string) => {
        setFicha(f => f && { ...f, [k]: v })
        if (errores[k]) setErrores(e => ({ ...e, [k]: '' }))
    }
    const volver = () => { setFicha(null); setError(''); setAviso(''); setParams({}) }

    // Identificador de la ficha en la barra superior
    const idFicha = ficha ? (ficha.id ? ficha.numero : 'Nueva') : null
    useEffect(() => {
        setFichaAbierta(idFicha ? { id: idFicha, volver } : null)
        return () => setFichaAbierta(null)
    }, [idFicha]) // eslint-disable-line react-hooks/exhaustive-deps
    const accion = (i: number, k: keyof Accion, v: string) => setFicha(f => f && { ...f, acciones: f.acciones.map((a, j) => (j === i ? { ...a, [k]: v } : a)) })

    const guardar = async () => {
        if (!supabase || !ficha || !puede(ficha.id ? 'editar' : 'crear')) return
        setError(''); setAviso('')
        const e: Record<string, string> = {}
        if (!ficha.numero.trim()) e.numero = 'Indica el código de la no conformidad.'
        if (!ficha.descripcion.trim()) e.descripcion = 'Describe la no conformidad detectada.'
        if (ficha.origen === 'Reclamación de cliente' && !ficha.reclamacion_id) e.reclamacion_id = 'Selecciona la reclamación de la que procede.'
        setErrores(e)
        if (Object.values(e).some(Boolean)) { setError('Revisa los campos marcados.'); return }
        const acciones = ficha.acciones.filter(a => a.descripcion.trim() || a.responsable.trim() || a.fecha_limite)
        if (acciones.some(a => !a.descripcion.trim())) { setError('Cada acción correctora necesita una descripción.'); return }
        if (ficha.calidad_fecha && ficha.eficaz !== true) { setError('Calidad solo puede dar el cierre si la acción ha sido eficaz.'); return }
        setGuardando(true)
        const datos = {
            numero: ficha.numero.trim(), fecha_apertura: vacioANull(ficha.fecha_apertura), area: vacioANull(ficha.area), reclamacion_id: vacioANull(ficha.reclamacion_id),
            origen: vacioANull(ficha.origen), descripcion: vacioANull(ficha.descripcion), causa_raiz: vacioANull(ficha.causa_raiz),
            fecha_verificacion: vacioANull(ficha.fecha_verificacion), eficaz: ficha.eficaz, evidencias: vacioANull(ficha.evidencias),
            area_fecha: ficha.area_fecha, calidad_fecha: ficha.calidad_fecha,
            lote_id: ficha.vinculo?.loteId ?? null, producto_id: ficha.vinculo?.productoId ?? null,
        }
        const res = ficha.id
            ? await supabase.from('no_conformidades').update(datos).eq('id', ficha.id).select('id').single()
            : await supabase.from('no_conformidades').insert(datos).select('id').single()
        if (res.error || !res.data) { setGuardando(false); setError(mensajeError(res.error)); return }
        const id = res.data.id as string

        // Acciones: se sustituyen por las de la ficha, en su orden
        const borrado = await supabase.from('acciones_correctoras').delete().eq('no_conformidad_id', id)
        if (borrado.error) { setGuardando(false); setError(mensajeError(borrado.error)); return }
        if (acciones.length) {
            const { error } = await supabase.from('acciones_correctoras').insert(acciones.map((a, orden) => ({
                no_conformidad_id: id, descripcion: a.descripcion.trim(), responsable: vacioANull(a.responsable), fecha_limite: vacioANull(a.fecha_limite), orden,
            })))
            if (error) { setGuardando(false); setError(mensajeError(error)); return }
        }

        // NC de un lote con al menos una conformidad (área o Calidad): el lote pasa a Aprobado
        let loteAprobado = ''
        const loteId = ficha.vinculo?.loteId
        if (loteId && (ficha.area_fecha || ficha.calidad_fecha)) {
            const { data: lote } = await supabase.from('lotes').select('numero, decision, observaciones').eq('id', loteId).single()
            if (lote && lote.decision !== 'Aprobado') {
                const nota = `Aprobado por conformidad de la no conformidad ${ficha.numero.trim()} (${fechaCorta(hoy())}).`
                const { error } = await supabase.from('lotes').update({
                    decision: 'Aprobado', responsable: vacioANull(perfil?.nombre), fecha_revision: hoy(),
                    observaciones: lote.observaciones ? `${lote.observaciones}\n${nota}` : nota,
                }).eq('id', loteId)
                if (error) { setGuardando(false); setError('No conformidad guardada, pero no se ha podido aprobar el lote: ' + mensajeError(error)); return }
                loteAprobado = lote.numero
            }
        }

        setGuardando(false)
        const num = ficha.numero
        volver()
        await cargarLista()
        setAviso(loteAprobado ? `No conformidad ${num} guardada. El lote ${loteAprobado} pasa a Aprobado.` : `No conformidad ${num} guardada correctamente.`)
    }

    const eliminar = async () => {
        if (!supabase || !ficha?.id) return
        const { error } = await supabase.from('no_conformidades').delete().eq('id', ficha.id)
        setConfirmarBorrado(false)
        if (error) { setError(mensajeError(error)); return }
        volver()
        await cargarLista()
        setAviso('No conformidad eliminada.')
    }

    const visibles = (filas ?? []).filter(f => [f.numero, f.area, f.origen, f.reclamaciones?.numero, f.lotes?.numero, f.productos?.nombre].join(' ').toLowerCase().includes(busqueda.toLowerCase()))
    const btnPrimario = 'inline-flex cursor-pointer items-center gap-2 rounded-md bg-[#111111] px-3 py-1.5 text-[13px] font-medium text-white transition hover:bg-[#e1251b] disabled:cursor-default disabled:opacity-50'
    const btnSecundario = 'inline-flex cursor-pointer items-center gap-2 rounded-md border border-[#e4e4e7] bg-white px-3 py-1.5 text-[13px] font-medium text-[#111111] transition hover:border-[#111111]'
    const tarjeta = 'overflow-hidden rounded-md border border-[#e4e4e7] bg-white break-inside-avoid'
    const cabecera = 'flex flex-wrap items-center gap-3 border-b border-[#e4e4e7] px-5 py-3'
    const numero = 'flex size-5 items-center justify-center rounded-full bg-[#f4f4f5] text-[11px] font-semibold text-[#52525b]'
    const opcionTarjeta = 'flex cursor-pointer items-center gap-3 rounded-md border border-[#e4e4e7] px-3 py-2 text-[13px] font-medium has-checked:border-[#e1251b] has-checked:bg-[#fde9e8] has-checked:text-[#e1251b]'
    const opcionesReclamacion = [{ id: '-', label: 'Sin vínculo' }, ...reclamaciones.map(r => ({ id: r.id, label: r.numero + (r.cliente ? ' · ' + r.cliente : '') }))]
    const estadoFicha = ficha ? estadoDe(ficha.eficaz, ficha.calidad_fecha, ficha.acciones.filter(a => a.descripcion.trim()).length) : ''

    return (
        <div className="w-full">
            {!ficha || (ficha.id !== null && ficha.id !== idUrl) ? (
                <>
                    {/* ---------- LISTADO ---------- */}
                    <div className="flex flex-wrap items-center justify-end gap-4 lg:hidden">
                        <h1 className="sr-only">No conformidades</h1>
                        <button type="button" disabled={!puede('crear')} onClick={nueva} className={btnPrimario}>
                            <svg className="size-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" aria-hidden="true"><path d="M12 5v14M5 12h14" /></svg>
                            Nueva no conformidad
                        </button>
                    </div>
                    <EnCabeceraSolo>
                        <button type="button" disabled={!puede('crear')} onClick={nueva} className={btnPrimario}>
                            <svg className="size-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" aria-hidden="true"><path d="M12 5v14M5 12h14" /></svg>
                            Nueva no conformidad
                        </button>
                    </EnCabeceraSolo>
                    <section className={'mt-6 lg:mt-0 ' + tarjeta}>
                        <div className="flex flex-wrap items-center justify-between gap-4 border-b border-[#e4e4e7] px-5 py-3">
                            <h2 className="text-[13px] font-semibold">Registro de no conformidades</h2>
                            <SearchField aria-label="Buscar no conformidad" placeholder="Buscar código, área, reclamación…" value={busqueda} onChange={setBusqueda} className="w-full sm:w-72" />
                        </div>
                        <div className="overflow-x-auto">
                            <table className="tabla-movil w-full min-w-[760px] text-left text-[13px]">
                                <thead className="bg-[#fafafa] text-xs font-semibold tracking-wide text-[#71717a] uppercase">
                                    <tr><th className="px-5 py-2.5">Código</th><th className="px-5 py-2.5">Apertura</th><th className="px-5 py-2.5">Área</th><th className="px-5 py-2.5">Origen</th><th className="px-5 py-2.5">Reclamación / lote</th><th className="px-5 py-2.5">Estado</th><th className="px-5 py-2.5"></th></tr>
                                </thead>
                                <tbody className="divide-y divide-[#f4f4f5] [&_td]:px-5 [&_td]:py-2.5 [&_td]:align-middle">
                                    {filas === null ? (
                                        [0, 1, 2, 3].map(i => (
                                            <tr key={i} aria-hidden="true">{[18, 16, 28, 28, 16, 16, 4].map((w, j) => <td key={j}><span className="block h-3.5 animate-pulse rounded bg-[#f4f4f5]" style={{ width: w * 4 }} /></td>)}</tr>
                                        ))
                                    ) : visibles.length ? visibles.map(f => {
                                        const estado = estadoDe(f.eficaz, f.calidad_fecha, f.acciones_correctoras?.[0]?.count ?? 0)
                                        return (
                                            <tr key={f.id} onClick={() => abrir(f.id)} className="cursor-pointer transition hover:bg-[#fafafa]">
                                                <td data-m="titulo" className="font-semibold">{f.numero}</td>
                                                <td data-m="meta">{fechaCorta(f.fecha_apertura)}</td>
                                                <td data-m="meta">{f.area || '—'}</td>
                                                <td data-m="meta">{f.origen || '—'}</td>
                                                <td data-m="meta">{f.reclamaciones?.numero || (f.lotes ? `Lote ${f.lotes.numero}${f.productos ? ' · ' + f.productos.nombre : ''}` : f.productos?.nombre) || '—'}</td>
                                                <td data-m="estado"><span className={claseEstado(estado)}>{estado}</span></td>
                                                <td data-m="oculto" className="text-right text-[#71717a]" aria-hidden="true">›</td>
                                            </tr>
                                        )
                                    }) : (
                                        <tr><td colSpan={7} className="py-12! text-center">
                                            {filas.length ? (
                                                <>
                                                    <p className="font-medium">Ninguna no conformidad coincide con la búsqueda.</p>
                                                    <button type="button" onClick={() => setBusqueda('')} className="mt-2 cursor-pointer text-[13px] text-[#e1251b] hover:underline">Limpiar búsqueda</button>
                                                </>
                                            ) : (
                                                <>
                                                    <p className="font-medium">Aún no hay no conformidades.</p>
                                                    <p className="mt-1 text-xs text-[#71717a]">Las no conformidades aparecen aquí cuando se abren.</p>
                                                    <button type="button" disabled={!puede('crear')} onClick={nueva} className={btnPrimario + ' mt-4'}>Nueva no conformidad</button>
                                                </>
                                            )}
                                        </td></tr>
                                    )}
                                </tbody>
                            </table>
                        </div>
                    </section>
                </>
            ) : (
                <>
                    {/* ---------- FICHA ---------- */}
                    <div className="flex flex-wrap items-center justify-between gap-4 print:hidden">
                        <div>
                            <div className="flex flex-wrap items-center gap-3">
                                <h1 className="text-lg font-semibold tracking-tight">{ficha.id ? ficha.numero : 'Nueva no conformidad'}</h1>
                                <span className={claseEstado(estadoFicha)}>{estadoFicha}</span>
                            </div>
                        </div>
                        <div className="flex flex-wrap gap-2 lg:hidden">
                            {ficha.id && <button type="button" onClick={() => window.print()} className={btnSecundario}>Imprimir / PDF</button>}
                            {ficha.id && esAdmin && <button type="button" onClick={() => setConfirmarBorrado(true)} className={btnSecundario + ' text-[#e1251b] hover:border-[#e1251b]'}>Eliminar</button>}
                        </div>
                        <EnCabeceraSolo>
                            {ficha.id && <button type="button" onClick={() => window.print()} className={btnSecundario}>Imprimir / PDF</button>}
                            {ficha.id && esAdmin && <button type="button" onClick={() => setConfirmarBorrado(true)} className={btnSecundario + ' text-[#e1251b] hover:border-[#e1251b]'}>Eliminar</button>}
                        </EnCabeceraSolo>
                    </div>
                    <h1 className="hidden text-xl font-semibold print:block">ALCHIBESA · Informe de no conformidad {ficha.numero} ({estadoFicha})</h1>
                    

                    <fieldset disabled={!puede(ficha.id ? 'editar' : 'crear')} className="mt-6 min-w-0 space-y-6">
                        {/* 1 */}
                        <section className={tarjeta}>
                            <div className={cabecera}><span className={numero}>1</span><h2 className="text-[13px] font-semibold">Identificación y origen del hallazgo</h2></div>
                            <div className="space-y-6 p-5">
                                {ficha.vinculo && (
                                    <div className="flex flex-wrap items-center gap-x-6 gap-y-1 rounded-md border border-[#e4e4e7] bg-[#fafafa] px-4 py-3 text-[13px]">
                                        <span className="text-xs font-semibold tracking-wide text-[#71717a] uppercase">Procede de control de calidad</span>
                                        <span><span className="text-[#71717a]">Producto:</span> <span className="font-medium">{ficha.vinculo.producto ?? 'Producto eliminado'}</span></span>
                                        <span><span className="text-[#71717a]">Lote:</span>{' '}
                                            {ficha.vinculo.loteId
                                                ? <Link to={`/control-calidad?tab=lotes&lote=${ficha.vinculo.loteId}`} className="font-medium text-[#e1251b] underline print:text-inherit print:no-underline">{ficha.vinculo.lote}</Link>
                                                : <span className="font-medium">Lote eliminado</span>}
                                        </span>
                                    </div>
                                )}
                                <div className="grid gap-x-6 gap-y-5 sm:grid-cols-2">
                                    <TextField label="Nº Código interno NC" placeholder="NC-2026-001" required errorMessage={errores.numero} value={ficha.numero} onChange={campo('numero')} />
                                    <TextField label="Fecha de apertura" type="date" value={ficha.fecha_apertura} onChange={campo('fecha_apertura')} />
                                    <SelectField label="Proceso / Área afectada" items={AREAS.map(a => ({ id: a, label: a }))} getItemKey={i => i.id} getItemLabel={i => i.label}
                                        value={ficha.area || null} onChange={(k: string | number | null) => campo('area')(String(k ?? ''))} />
                                    <SelectField label="Vínculo con reclamación" errorMessage={errores.reclamacion_id} isInvalid={!!errores.reclamacion_id} items={opcionesReclamacion} getItemKey={i => i.id} getItemLabel={i => i.label}
                                        value={ficha.reclamacion_id || '-'} onChange={(k: string | number | null) => campo('reclamacion_id')(k === null || k === '-' ? '' : String(k))} />
                                </div>
                                <fieldset>
                                    <legend className="mb-2 text-[12.5px] font-medium">Origen de la desviación</legend>
                                    <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
                                        {ORIGENES.map(o => (
                                            <label key={o} className={opcionTarjeta}>
                                                <input type="radio" name="origen" className="size-4 accent-[#e1251b]" checked={ficha.origen === o} onChange={() => campo('origen')(o)} /> {o}
                                            </label>
                                        ))}
                                    </div>
                                </fieldset>
                                <TextareaField label="Descripción de la no conformidad detectada (hechos objetivos evidenciados)" required errorMessage={errores.descripcion} rows={3}
                                    placeholder="Describa la desviación frente a la fórmula química, método operativo o requisito normativo…" value={ficha.descripcion} onChange={campo('descripcion')} />
                            </div>
                        </section>

                        {/* 2 */}
                        <section className={tarjeta}>
                            <div className={cabecera}><span className={numero}>2</span><h2 className="text-[13px] font-semibold">Análisis de la causa raíz</h2><span className="text-sm text-[#71717a]">¿Por qué ha ocurrido?</span></div>
                            <div className="p-5">
                                <TextareaField label="Metodología de análisis aplicada (Ej: 5 Porqués, Diagrama de Ishikawa, Análisis técnico)" rows={3}
                                    placeholder="Indique los factores causales (fallo de maquinaria, materia prima fuera de especificaciones, error de pesaje, etc.)…" value={ficha.causa_raiz} onChange={campo('causa_raiz')} />
                            </div>
                        </section>

                        {/* 3 */}
                        <section className={tarjeta}>
                            <div className={cabecera}><span className={numero}>3</span><h2 className="text-[13px] font-semibold">Plan de acciones correctoras</h2><span className="text-sm text-[#71717a]">Para eliminar la causa y evitar repetición</span></div>
                            <div className="overflow-x-auto">
                                <table className="w-full min-w-[680px] text-left text-[13px]">
                                    <thead className="bg-[#fafafa] text-xs font-semibold tracking-wide text-[#71717a] uppercase">
                                        <tr><th className="w-[52%] px-5 py-2.5">Descripción de la acción correctora</th><th className="w-[24%] px-5 py-2.5">Responsable de ejecución</th><th className="w-[18%] px-5 py-2.5">Fecha límite</th><th className="px-5 py-2.5"></th></tr>
                                    </thead>
                                    <tbody className="divide-y divide-[#f4f4f5] [&_td]:px-5 [&_td]:py-2.5 [&_td]:align-middle">
                                        {ficha.acciones.map((a, i) => (
                                            <tr key={i}>
                                                <td><div className="print:hidden"><Input aria-label={`Descripción de la acción ${i + 1}`} placeholder={`Acción ${i + 1}`} value={a.descripcion} onChange={e => accion(i, 'descripcion', e.target.value)} /></div><span className="hidden print:inline">{a.descripcion || '—'}</span></td>
                                                <td><div className="print:hidden"><AutocompleteCombobox aria-label={`Responsable de la acción ${i + 1}`} placeholder="Buscar usuario…" allowsCustomValue menuTrigger="focus"
                                                    emptyState="Ningún usuario coincide." items={opcionesUsuarios} getItemKey={o => o.id} getItemLabel={o => o.id}
                                                    inputValue={a.responsable} onInputChange={v => accion(i, 'responsable', v)}
                                                    value={usuarios.includes(a.responsable) ? a.responsable : null} onChange={(k: string | number | null) => { if (k !== null) accion(i, 'responsable', String(k)) }} /></div><span className="hidden print:inline">{a.responsable || '—'}</span></td>
                                                <td><div className="print:hidden"><Input type="date" aria-label={`Fecha límite de la acción ${i + 1}`} value={a.fecha_limite} onChange={e => accion(i, 'fecha_limite', e.target.value)} /></div><span className="hidden print:inline">{a.fecha_limite ? fechaCorta(a.fecha_limite) : '—'}</span></td>
                                                <td className="text-right">
                                                    <button type="button" aria-label={`Quitar acción ${i + 1}`} className="cursor-pointer rounded-md p-1.5 text-[#71717a] transition hover:bg-[#fde9e8] hover:text-[#e1251b] print:hidden"
                                                        onClick={() => setFicha(f => f && { ...f, acciones: f.acciones.length > 1 ? f.acciones.filter((_, j) => j !== i) : [accionVacia()] })}>
                                                        <svg className="size-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true"><path d="M18 6 6 18M6 6l12 12" /></svg>
                                                    </button>
                                                </td>
                                            </tr>
                                        ))}
                                    </tbody>
                                </table>
                            </div>
                            <div className="border-t border-[#f4f4f5] px-5 py-3 print:hidden">
                                <button type="button" className={btnSecundario} onClick={() => setFicha(f => f && { ...f, acciones: [...f.acciones, accionVacia()] })}>
                                    <svg className="size-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" aria-hidden="true"><path d="M12 5v14M5 12h14" /></svg>
                                    Añadir acción
                                </button>
                            </div>
                        </section>

                        {/* 4 */}
                        <section className={tarjeta}>
                            <div className={cabecera}><span className={numero}>4</span><h2 className="text-[13px] font-semibold">Seguimiento y verificación de la eficacia</h2></div>
                            <div className="space-y-6 p-5">
                                <div className="grid gap-x-6 gap-y-5 lg:grid-cols-4">
                                    <TextField label="Fecha de verificación" type="date" value={ficha.fecha_verificacion} onChange={campo('fecha_verificacion')} />
                                    <fieldset className="lg:col-span-3">
                                        <legend className="mb-2 text-[12.5px] font-medium">¿La acción correctora ha sido eficaz para eliminar la causa raíz?</legend>
                                        <div className="sm:hidden"><Segmentado opciones={[{ id: 'si', label: 'Sí' }, { id: 'no', label: 'No' }]} valor={ficha.eficaz === true ? 'si' : ficha.eficaz === false ? 'no' : null} onChange={(k: string | number | null) => setFicha(f => f && { ...f, eficaz: k === 'si' })} descripcion={ficha.eficaz === true ? 'Se cierra la NC definitivamente.' : ficha.eficaz === false ? 'Requiere un nuevo plan de acciones.' : undefined} /></div>
                                        <div className="hidden gap-4 sm:grid sm:grid-cols-2">
                                            <label className="flex cursor-pointer items-center gap-3 rounded-md border border-[#e4e4e7] px-3 py-2 text-[13px] font-medium has-checked:border-[#111111] has-checked:bg-[#f4f4f5]">
                                                <input type="radio" name="eficacia" className="size-4 accent-[#111111]" checked={ficha.eficaz === true} onChange={() => setFicha(f => f && { ...f, eficaz: true })} /> Sí (se cierra la NC definitivamente)
                                            </label>
                                            <label className={opcionTarjeta}>
                                                <input type="radio" name="eficacia" className="size-4 accent-[#e1251b]" checked={ficha.eficaz === false} onChange={() => setFicha(f => f && { ...f, eficaz: false })} /> No (requiere un nuevo plan de acciones)
                                            </label>
                                        </div>
                                    </fieldset>
                                </div>
                                <TextareaField label="Evidencias objetivas del cierre / Observaciones de eficacia" rows={3}
                                    placeholder="Registrar datos de nuevos lotes conformes, inspecciones visuales satisfactorias, etc…" value={ficha.evidencias} onChange={campo('evidencias')} />
                            </div>
                        </section>

                        {/* 5 */}
                        <section className={tarjeta}>
                            <div className={cabecera}><span className={numero}>5</span><h2 className="text-[13px] font-semibold">Autorizaciones y cierre formal</h2></div>
                            <div className="grid gap-x-6 gap-y-5 p-5 md:grid-cols-2">
                                {([['area', 'Responsable del área / proceso'], ['calidad', 'Responsable de calidad (cierre)']] as const).map(([clave, titulo]) => {
                                    const fecha = ficha[`${clave}_fecha`]
                                    const nombre = ficha[`${clave}_nombre`]
                                    const pendienteDeGuardar = fecha && !nombre
                                    return (
                                        <div key={clave} className="flex flex-col gap-3 rounded-md border border-[#e4e4e7] p-5">
                                            <p className="text-xs font-bold tracking-wide text-[#e1251b] uppercase">{titulo}</p>
                                            {fecha ? (
                                                <div className="text-sm">
                                                    <p className="font-semibold">{pendienteDeGuardar ? 'Conformidad a tu nombre' : nombre}</p>
                                                    <p className="text-[#71717a]">{pendienteDeGuardar ? 'Se registrará al guardar' : 'Conforme el ' + fechaCorta(fecha)}</p>
                                                </div>
                                            ) : (
                                                <p className="text-sm text-[#71717a]">Sin conformidad</p>
                                            )}
                                            <button type="button" disabled={!puede('aprobar')} className={btnSecundario + ' mt-auto self-start print:hidden'} onClick={() => setFicha(f => f && { ...f, [`${clave}_fecha`]: fecha ? null : hoy(), [`${clave}_nombre`]: null })}>
                                                {fecha ? 'Retirar conformidad' : 'Dar conformidad'}
                                            </button>
                                        </div>
                                    )
                                })}
                            </div>
                            <p className="border-t border-[#f4f4f5] px-5 py-2.5 text-xs text-[#71717a] print:hidden">La NC queda cerrada cuando la acción es eficaz y Calidad da su conformidad. Se registra con tu usuario y la fecha del día al guardar.</p>
                        </section>
                    </fieldset>

                    {/* Barra de guardado: siempre visible al pie mientras se rellena la ficha */}
                    <div className="barra-acciones max-sm:[&>button]:min-h-11 max-sm:[&>button]:grow max-sm:[&>button]:basis-[calc(50%-0.375rem)] max-sm:[&>button]:justify-center max-sm:[&>button]:text-[14px] max-sm:[&>button]:mr-0 sticky bottom-[calc(4rem+env(safe-area-inset-bottom))] lg:bottom-0 z-10 mt-6 flex items-center gap-3 rounded-md border border-[#e4e4e7] bg-white/95 px-5 py-3 backdrop-blur print:hidden">
                        <p className="mr-auto text-xs text-[#71717a] max-sm:hidden">Solo son obligatorios los campos con <span className="text-[#e1251b]">*</span>. El resto se puede completar más adelante.</p>
                        <button type="button" onClick={volver} className={btnSecundario}>Cancelar</button>
                        <button type="button" onClick={guardar} disabled={guardando || !puede(ficha.id ? 'editar' : 'crear')} className={btnPrimario}>{guardando ? 'Guardando…' : 'Guardar'}</button>
                    </div>
                </>
            )}

            {error
                ? <Toast mensaje={error} tipo="error" onClose={() => setError('')} />
                : <Toast mensaje={aviso} onClose={() => setAviso('')} />}

            <ConfirmDialog
                open={confirmarBorrado}
                onOpenChange={setConfirmarBorrado}
                title={`¿Eliminar la no conformidad ${ficha?.numero ?? ''}?`}
                description={`Se eliminará la no conformidad ${ficha?.numero ?? ''} y sus acciones. Esta acción no se puede deshacer.`}
                confirmLabel="Eliminar no conformidad"
                cancelLabel="Cancelar"
                destructive
                onConfirm={eliminar}
            />
        </div>
    )
}
