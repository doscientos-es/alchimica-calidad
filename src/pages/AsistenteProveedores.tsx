import { useEffect, useState } from 'react'
import Toast from '../components/Toast'
import { useOutletContext, useSearchParams } from 'react-router-dom'
import { AutocompleteCombobox, ConfirmDialog, SearchField, SelectField, TextareaField, TextField } from '@doscientos/ui'
import { supabase } from '../lib/auth'
import { claseEstado, fechaCorta, hoy, mensajeError, siguienteNumero, vacioANull, type ContextoApp } from '../lib/datos'
import { Segmentado } from '../components/Segmentado'
import { EnCabeceraSolo } from '../components/EnCabecera'

type Fila = { id: string; numero_entrada: string; fecha_recepcion: string | null; proveedor: string; materia_prima: string | null; puntuacion_total: number; dictamen: string | null }
type Ficha = {
    id: string | null
    numero_entrada: string; fecha_recepcion: string; proveedor: string; materia_prima: string; lote_proveedor: string; albaran: string; cantidad: string
    p_plazo: number; p_envase: number; p_documentacion: number; p_administrativa: number
    dictamen: string; observaciones: string
    created_at: string | null
}

const CRITERIOS = [
    { clave: 'p_plazo', codigo: '1.0', nombre: 'Plazo de entrega y logística', definicion: 'Puntualidad en la entrega según fecha acordada.' },
    { clave: 'p_envase', codigo: '2.0', nombre: 'Estado del envase y embalaje', definicion: 'Palets flejados, ausencia de fugas, bidones sin abolladuras.' },
    { clave: 'p_documentacion', codigo: '3.0', nombre: 'Documentación técnica obligatoria', definicion: 'Entrega de Ficha de Seguridad (FDS) y Certificado de Análisis de lote.' },
    { clave: 'p_administrativa', codigo: '4.0', nombre: 'Correspondencia administrativa', definicion: 'El material recibido coincide exactamente con el pedido de compra.' },
] as const
const PUNTOS = Array.from({ length: 11 }, (_, i) => ({ id: String(10 - i), label: String(10 - i) }))

const fichaVacia = (numero = ''): Ficha => ({
    id: null, numero_entrada: numero, fecha_recepcion: hoy(), proveedor: '', materia_prima: '', lote_proveedor: '', albaran: '', cantidad: '',
    p_plazo: 10, p_envase: 10, p_documentacion: 10, p_administrativa: 10, dictamen: '', observaciones: '', created_at: null,
})

export function AsistenteProveedores() {
    const { perfil, setFichaAbierta } = useOutletContext<ContextoApp>()
    const esAdmin = perfil?.rol === 'admin'
    const [filas, setFilas] = useState<Fila[] | null>(null)
    const [busqueda, setBusqueda] = useState('')
    const [ficha, setFicha] = useState<Ficha | null>(null)
    const [guardando, setGuardando] = useState(false)
    const [error, setError] = useState('')
    const [aviso, setAviso] = useState('')
    const [confirmarBorrado, setConfirmarBorrado] = useState(false)
    const [errores, setErrores] = useState<Record<string, string>>({})
    const [params, setParams] = useSearchParams()
    const idUrl = params.get('id')
    const tab = params.get('tab') === 'proveedores' ? 'proveedores' : 'registros'
    const [busquedaProv, setBusquedaProv] = useState('')

    const consultaLista = () => supabase!
        .from('evaluaciones_proveedor')
        .select('id, numero_entrada, fecha_recepcion, proveedor, materia_prima, puntuacion_total, dictamen')
        .order('created_at', { ascending: false })

    const cargarLista = async () => {
        if (!supabase) return
        const { data, error } = await consultaLista()
        if (error) setError(mensajeError(error))
        setFilas((data ?? []) as Fila[])
    }

    useEffect(() => {
        if (!supabase) return
        consultaLista().then(({ data, error }) => {
            if (error) setError(mensajeError(error))
            setFilas((data ?? []) as Fila[])
        })
    }, [])

    const nueva = async () => {
        setError(''); setAviso(''); setErrores({})
        if (idUrl || tab !== 'registros') setParams({})
        setFicha(fichaVacia(await siguienteNumero('evaluaciones_proveedor', 'numero_entrada', 'ENT')))
    }

    const abrir = async (id: string) => {
        if (!supabase) return
        setError(''); setAviso('')
        const { data, error } = await supabase.from('evaluaciones_proveedor').select('*').eq('id', id).single()
        if (error || !data) { setError(mensajeError(error)); setParams({}); return }
        if (params.get('id') !== id) setParams({ id })
        setErrores({})
        const texto = (v: unknown) => (v === null || v === undefined ? '' : String(v))
        setFicha({
            id: data.id, numero_entrada: data.numero_entrada, fecha_recepcion: texto(data.fecha_recepcion), proveedor: texto(data.proveedor),
            materia_prima: texto(data.materia_prima), lote_proveedor: texto(data.lote_proveedor), albaran: texto(data.albaran), cantidad: texto(data.cantidad),
            p_plazo: data.p_plazo, p_envase: data.p_envase, p_documentacion: data.p_documentacion, p_administrativa: data.p_administrativa,
            dictamen: texto(data.dictamen), observaciones: texto(data.observaciones), created_at: data.created_at,
        })
    }

    // Abre la ficha indicada en ?id= (también con atrás/adelante del navegador)
    useEffect(() => {
        if (idUrl && ficha?.id !== idUrl) Promise.resolve().then(() => abrir(idUrl))
    }, [idUrl]) // eslint-disable-line react-hooks/exhaustive-deps

    // Proveedores ya registrados, para elegirlos en un desplegable
    const [recepciones, setRecepciones] = useState<{ proveedor: string }[]>([])
    useEffect(() => {
        supabase?.from('evaluaciones_proveedor').select('proveedor').order('fecha_recepcion', { ascending: false })
            .then(({ data }) => setRecepciones(data ?? []))
    }, [ficha?.id])
    const proveedores = [...new Set(recepciones.map(r => r.proveedor.trim()).filter(Boolean))].sort((a, b) => a.localeCompare(b, 'es')).map(c => ({ id: c }))
    // Al abrir se ven todas las opciones; solo se filtra cuando escribes algo distinto de lo elegido
    // Proveedor: buscar uno existente o añadir uno nuevo (se crea al guardar la recepción)
    const NUEVO = '\u0000nuevo'
    const textoProv = (ficha?.proveedor ?? '').trim()
    const provExiste = proveedores.some(c => c.id.toLowerCase() === textoProv.toLowerCase())
    const nRecepciones = (n: string) => recepciones.filter(r => r.proveedor.trim().toLowerCase() === n.toLowerCase()).length
    const opcionesProv = (): { id: string; nuevo?: boolean }[] => [
        ...(textoProv && !provExiste ? [{ id: NUEVO, nuevo: true }] : []),
        ...filtrar(proveedores, ficha?.proveedor ?? ''),
    ]
    const filtrar = <T extends { id: string }>(lista: T[], texto: string) => {
        const q = texto.trim().toLowerCase()
        return !q || lista.some(o => o.id.toLowerCase() === q) ? lista : lista.filter(o => o.id.toLowerCase().includes(q))
    }

    const campo = (k: keyof Ficha) => (v: string) => {
        setFicha(f => f && { ...f, [k]: v })
        if (errores[k]) setErrores(e => ({ ...e, [k]: '' }))
    }
    const volver = () => { setFicha(null); setError(''); setAviso(''); setParams({}) }

    // Identificador de la ficha en la barra superior
    const verFicha = !!ficha && (ficha.id === null ? tab === 'registros' : ficha.id === idUrl)
    const idFicha = ficha && verFicha ? (ficha.id ? ficha.numero_entrada : 'Nueva') : null
    useEffect(() => {
        setFichaAbierta(idFicha ? { id: idFicha, volver } : null)
        return () => setFichaAbierta(null)
    }, [idFicha]) // eslint-disable-line react-hooks/exhaustive-deps

    const guardar = async () => {
        if (!supabase || !ficha) return
        setError(''); setAviso('')
        const e: Record<string, string> = {}
        if (!ficha.numero_entrada.trim()) e.numero_entrada = 'Indica el número de registro de entrada.'
        if (!ficha.proveedor.trim()) e.proveedor = 'Indica el proveedor o fabricante.'
        if (!ficha.dictamen) e.dictamen = 'Indica si el material se acepta o se rechaza.'
        setErrores(e)
        if (Object.values(e).some(Boolean)) { setError('Revisa los campos marcados.'); return }
        setGuardando(true)
        const datos = {
            numero_entrada: ficha.numero_entrada.trim(), fecha_recepcion: vacioANull(ficha.fecha_recepcion), proveedor: ficha.proveedor.trim(),
            materia_prima: vacioANull(ficha.materia_prima), lote_proveedor: vacioANull(ficha.lote_proveedor), albaran: vacioANull(ficha.albaran),
            cantidad: vacioANull(ficha.cantidad), p_plazo: ficha.p_plazo, p_envase: ficha.p_envase, p_documentacion: ficha.p_documentacion,
            p_administrativa: ficha.p_administrativa, dictamen: ficha.dictamen, observaciones: vacioANull(ficha.observaciones),
        }
        const res = ficha.id
            ? await supabase.from('evaluaciones_proveedor').update(datos).eq('id', ficha.id).select('id').single()
            : await supabase.from('evaluaciones_proveedor').insert(datos).select('id').single()
        setGuardando(false)
        if (res.error || !res.data) { setError(mensajeError(res.error)); return }
        const num = ficha.numero_entrada
        volver()
        await cargarLista()
        setAviso(`Recepción ${num} guardada correctamente.`)
    }

    const eliminar = async () => {
        if (!supabase || !ficha?.id) return
        const { error } = await supabase.from('evaluaciones_proveedor').delete().eq('id', ficha.id)
        setConfirmarBorrado(false)
        if (error) { setError(mensajeError(error)); return }
        volver()
        await cargarLista()
        setAviso('Recepción eliminada.')
    }

    const total = ficha ? ficha.p_plazo + ficha.p_envase + ficha.p_documentacion + ficha.p_administrativa : 0
    const visibles = (filas ?? []).filter(f => [f.numero_entrada, f.proveedor, f.materia_prima, f.dictamen].join(' ').toLowerCase().includes(busqueda.toLowerCase()))
    // Pestaña Proveedores: las recepciones agrupadas por proveedor (la primera de cada uno es la más reciente)
    const porProveedor = new Map<string, Fila[]>()
    for (const f of filas ?? []) {
        const clave = f.proveedor.trim().toLowerCase()
        porProveedor.set(clave, [...(porProveedor.get(clave) ?? []), f])
    }
    const resumen = [...porProveedor.entries()].map(([clave, rs]) => ({
        clave, nombre: rs[0].proveedor.trim(), recepciones: rs.length,
        media: rs.reduce((a, f) => a + f.puntuacion_total, 0) / rs.length,
        aceptadas: rs.filter(f => f.dictamen === 'Aceptado').length,
        rechazadas: rs.filter(f => f.dictamen === 'Rechazado').length,
        ultima: rs.reduce((a, f) => ((f.fecha_recepcion ?? '') > a ? f.fecha_recepcion! : a), ''),
    })).sort((a, b) => a.nombre.localeCompare(b.nombre, 'es'))
    const resumenVisible = resumen.filter(x => x.clave.includes(busquedaProv.trim().toLowerCase()))
    const verRecepciones = (nombre: string) => { setBusqueda(nombre); setParams({}) }
    const pestaña = (activa: boolean) => 'cursor-pointer rounded-md px-2 py-2 text-[13px] font-medium transition max-sm:whitespace-nowrap sm:rounded-none sm:border-b-2 sm:px-3 sm:pt-0 sm:pb-2.5 ' + (activa ? 'bg-white text-[#111111] shadow-sm sm:border-[#e1251b] sm:bg-transparent sm:text-[#e1251b] sm:shadow-none' : 'text-[#71717a] sm:border-transparent hover:text-[#111111]')
    const btnPrimario = 'inline-flex cursor-pointer items-center gap-2 rounded-md bg-[#111111] px-3 py-1.5 text-[13px] font-medium text-white transition hover:bg-[#e1251b] disabled:cursor-default disabled:opacity-50'
    const btnSecundario = 'inline-flex cursor-pointer items-center gap-2 rounded-md border border-[#e4e4e7] bg-white px-3 py-1.5 text-[13px] font-medium text-[#111111] transition hover:border-[#111111]'
    const tarjeta = 'overflow-hidden rounded-md border border-[#e4e4e7] bg-white break-inside-avoid'
    const cabecera = 'flex flex-wrap items-center gap-3 border-b border-[#e4e4e7] px-5 py-3'
    const numero = 'flex size-5 items-center justify-center rounded-full bg-[#f4f4f5] text-[11px] font-semibold text-[#52525b]'

    return (
        <div className="w-full">
            {!ficha || !verFicha ? (
                <>
                    <nav className="mb-5 grid grid-cols-2 gap-1 rounded-lg bg-[#e9e9ec] p-1 sm:mb-8 sm:flex sm:gap-2 sm:rounded-none sm:border-b sm:border-[#e4e4e7] sm:bg-transparent sm:p-0 print:hidden">
                        <button type="button" className={pestaña(tab === 'registros')} onClick={() => setParams({})}>Registros</button>
                        <button type="button" className={pestaña(tab === 'proveedores')} onClick={() => setParams({ tab: 'proveedores' })}>Proveedores</button>
                    </nav>
                    {/* ---------- LISTADO ---------- */}
                    <div className="flex flex-wrap items-center justify-end gap-4 lg:hidden">
                        <h1 className="sr-only">Recepción de proveedores</h1>
                        <button type="button" onClick={nueva} className={btnPrimario}>
                            <svg className="size-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" aria-hidden="true"><path d="M12 5v14M5 12h14" /></svg>
                            Nueva recepción
                        </button>
                    </div>
                    <EnCabeceraSolo>
                        <button type="button" onClick={nueva} className={btnPrimario}>
                            <svg className="size-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" aria-hidden="true"><path d="M12 5v14M5 12h14" /></svg>
                            Nueva recepción
                        </button>
                    </EnCabeceraSolo>
                    {tab === 'proveedores' ? (
                    <section className={'mt-6 lg:mt-0 ' + tarjeta}>
                        <div className="flex flex-wrap items-center justify-between gap-4 border-b border-[#e4e4e7] px-5 py-3">
                            <h2 className="text-[13px] font-semibold">Listado de proveedores</h2>
                            <SearchField aria-label="Buscar proveedor" placeholder="Buscar proveedor…" value={busquedaProv} onChange={setBusquedaProv} className="w-full sm:w-72" />
                        </div>
                        <div className="overflow-x-auto">
                            <table className="tabla-movil w-full min-w-[760px] text-left text-[13px]">
                                <thead className="bg-[#fafafa] text-xs font-semibold tracking-wide text-[#71717a] uppercase">
                                    <tr><th className="px-5 py-2.5">Proveedor</th><th className="px-5 py-2.5 text-right">Recepciones</th><th className="px-5 py-2.5 text-right">Aceptadas</th><th className="px-5 py-2.5 text-right">Rechazadas</th><th className="px-5 py-2.5 text-right">Puntuación media</th><th className="px-5 py-2.5">Última recepción</th><th className="px-5 py-2.5"></th></tr>
                                </thead>
                                <tbody className="divide-y divide-[#f4f4f5] [&_td]:px-5 [&_td]:py-2.5 [&_td]:align-middle">
                                    {filas === null ? (
                                        [0, 1, 2, 3].map(i => (
                                            <tr key={i} aria-hidden="true">{[32, 14, 14, 14, 14, 16, 4].map((w, j) => <td key={j}><span className="block h-3.5 animate-pulse rounded bg-[#f4f4f5]" style={{ width: w * 4 }} /></td>)}</tr>
                                        ))
                                    ) : resumenVisible.length ? resumenVisible.map(x => (
                                        <tr key={x.clave} onClick={() => verRecepciones(x.nombre)} title={'Ver las recepciones de ' + x.nombre} className="cursor-pointer transition hover:bg-[#fafafa]">
                                            <td data-m="titulo" className="font-semibold">{x.nombre}</td>
                                            <td data-m="meta" className="text-right tabular-nums">{x.recepciones}<span className="sm:hidden"> {x.recepciones === 1 ? 'recepción' : 'recepciones'}</span></td>
                                            <td data-m="oculto" className="text-right tabular-nums">{x.aceptadas}</td>
                                            <td data-m={x.rechazadas ? 'meta' : 'oculto'} className={'text-right tabular-nums ' + (x.rechazadas ? 'font-medium text-[#b4231a]' : 'text-[#71717a]')}>{x.rechazadas}<span className="sm:hidden"> {x.rechazadas === 1 ? 'rechazada' : 'rechazadas'}</span></td>
                                            <td data-m="meta" className="text-right font-medium tabular-nums">{x.media.toLocaleString('es-ES', { maximumFractionDigits: 1 })} <span className="text-[#71717a]">/ 40</span></td>
                                            <td data-m="meta">{fechaCorta(x.ultima)}</td>
                                            <td data-m="oculto" className="text-right text-[#71717a]" aria-hidden="true">›</td>
                                        </tr>
                                    )) : (
                                        <tr><td colSpan={7} className="py-12! text-center">
                                            <p className="font-medium">{resumen.length ? 'Ningún proveedor coincide con la búsqueda.' : 'Aún no hay proveedores.'}</p>
                                            {!resumen.length && <p className="mt-1 text-xs text-[#71717a]">Se añaden solos al registrar una recepción.</p>}
                                        </td></tr>
                                    )}
                                </tbody>
                            </table>
                        </div>
                    </section>
                    ) : (
                    <section className={'mt-6 lg:mt-0 ' + tarjeta}>
                        <div className="flex flex-wrap items-center justify-between gap-4 border-b border-[#e4e4e7] px-5 py-3">
                            <h2 className="text-[13px] font-semibold">Registro de recepciones</h2>
                            <SearchField aria-label="Buscar recepción" placeholder="Buscar entrada, proveedor, material…" value={busqueda} onChange={setBusqueda} className="w-full sm:w-72" />
                        </div>
                        <div className="overflow-x-auto">
                            <table className="tabla-movil w-full min-w-[760px] text-left text-[13px]">
                                <thead className="bg-[#fafafa] text-xs font-semibold tracking-wide text-[#71717a] uppercase">
                                    <tr><th className="px-5 py-2.5">Entrada</th><th className="px-5 py-2.5">Fecha</th><th className="px-5 py-2.5">Proveedor</th><th className="px-5 py-2.5">Material</th><th className="px-5 py-2.5 text-right">Puntuación</th><th className="px-5 py-2.5">Dictamen</th><th className="px-5 py-2.5"></th></tr>
                                </thead>
                                <tbody className="divide-y divide-[#f4f4f5] [&_td]:px-5 [&_td]:py-2.5 [&_td]:align-middle">
                                    {filas === null ? (
                                        [0, 1, 2, 3].map(i => (
                                            <tr key={i} aria-hidden="true">{[18, 16, 32, 28, 14, 16, 4].map((w, j) => <td key={j}><span className="block h-3.5 animate-pulse rounded bg-[#f4f4f5]" style={{ width: w * 4 }} /></td>)}</tr>
                                        ))
                                    ) : visibles.length ? visibles.map(f => (
                                        <tr key={f.id} onClick={() => abrir(f.id)} className="cursor-pointer transition hover:bg-[#fafafa]">
                                            <td data-m="titulo" className="font-semibold">{f.numero_entrada}</td>
                                            <td data-m="meta">{fechaCorta(f.fecha_recepcion)}</td>
                                            <td data-m="meta">{f.proveedor}</td>
                                            <td data-m="meta">{f.materia_prima || '—'}</td>
                                            <td data-m="meta" className="text-right font-medium tabular-nums">{f.puntuacion_total} <span className="text-[#71717a]">/ 40</span></td>
                                            <td data-m="estado"><span className={claseEstado(f.dictamen)}>{f.dictamen ?? 'Sin dictamen'}</span></td>
                                            <td data-m="oculto" className="text-right text-[#71717a]" aria-hidden="true">›</td>
                                        </tr>
                                    )) : (
                                        <tr><td colSpan={7} className="py-12! text-center">
                                            {filas.length ? (
                                                <>
                                                    <p className="font-medium">Ninguna recepción coincide con la búsqueda.</p>
                                                    <button type="button" onClick={() => setBusqueda('')} className="mt-2 cursor-pointer text-[13px] text-[#e1251b] hover:underline">Limpiar búsqueda</button>
                                                </>
                                            ) : (
                                                <>
                                                    <p className="font-medium">Aún no hay recepciones.</p>
                                                    <p className="mt-1 text-xs text-[#71717a]">Las recepciones aparecen aquí cuando se registran.</p>
                                                    <button type="button" onClick={nueva} className={btnPrimario + ' mt-4'}>Nueva recepción</button>
                                                </>
                                            )}
                                        </td></tr>
                                    )}
                                </tbody>
                            </table>
                        </div>
                    </section>
                    )}
                </>
            ) : (
                <>
                    {/* ---------- FICHA ---------- */}
                    <div className="flex flex-wrap items-center justify-between gap-4 print:hidden">
                        <div>
                            <div className="flex flex-wrap items-center gap-3">
                                <h1 className="text-lg font-semibold tracking-tight">{ficha.id ? ficha.proveedor || ficha.numero_entrada : 'Nueva recepción'}</h1>
                                <span className={claseEstado(ficha.dictamen || null)}>{ficha.dictamen || 'Sin dictamen'}</span>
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
                    <h1 className="hidden text-xl font-semibold print:block">ALCHIBESA · Recepción y evaluación de proveedor {ficha.numero_entrada}</h1>
                    

                    <div className="mt-6 space-y-6">
                        {/* 1 */}
                        <section className={tarjeta}>
                            <div className={cabecera}><span className={numero}>1</span><h2 className="text-[13px] font-semibold">Datos del suministro y albarán</h2></div>
                            <div className="grid gap-x-6 gap-y-5 p-5 sm:grid-cols-2">
                                <TextField label="Nº Registro entrada" placeholder="ENT-2026-001" required errorMessage={errores.numero_entrada} value={ficha.numero_entrada} onChange={campo('numero_entrada')} />
                                <TextField label="Fecha de recepción" type="date" value={ficha.fecha_recepcion} onChange={campo('fecha_recepcion')} />
                                <AutocompleteCombobox label={<><span>Proveedor / Fabricante origen</span><span aria-hidden="true" className="text-destructive ml-0.5">*</span><span className="sr-only"> (obligatorio)</span></>} placeholder="Buscar o añadir proveedor…" isRequired allowsCustomValue menuTrigger="focus" filterMode="external"
                                    errorMessage={errores.proveedor} isInvalid={!!errores.proveedor} emptyState="Aún no hay proveedores. Escribe el nombre para añadir el primero."
                                    items={opcionesProv()} getItemKey={c => c.id} getItemLabel={c => c.nuevo ? textoProv : c.id}
                                    renderItem={c => c.nuevo ? (
                                        <span className="flex items-center gap-2.5 py-0.5">
                                            <span className="flex size-7 shrink-0 items-center justify-center rounded-full bg-[#e1251b] text-white"><svg className="size-3.5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round"><path d="M12 5v14M5 12h14" /></svg></span>
                                            <span className="flex min-w-0 flex-col"><span className="truncate font-medium">Añadir «{textoProv}»</span><span className="text-xs text-[#71717a]">Nuevo proveedor</span></span>
                                        </span>
                                    ) : (
                                        <span className="flex items-center gap-2.5 py-0.5">
                                            <span className="flex size-7 shrink-0 items-center justify-center rounded-full bg-[#f4f4f5] text-[11px] font-bold text-[#52525b]">{c.id.slice(0, 2).toUpperCase()}</span>
                                            <span className="flex min-w-0 flex-col"><span className="truncate">{c.id}</span><span className="text-xs text-[#71717a]">{nRecepciones(c.id)} recepción{nRecepciones(c.id) === 1 ? '' : 'es'}</span></span>
                                        </span>
                                    )}
                                    inputValue={ficha.proveedor} onInputChange={v => { if (v !== ficha.proveedor) campo('proveedor')(v) }}
                                    value={proveedores.some(c => c.id === ficha.proveedor) ? ficha.proveedor : null} onChange={k => { if (k === null) return; if (k === NUEVO) { (document.activeElement as HTMLElement | null)?.blur() } campo('proveedor')(k === NUEVO ? textoProv : String(k)) }}
                                    description={textoProv ? (provExiste
                                        ? <span className="inline-flex items-center gap-1 text-[#166534]"><svg className="size-3.5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round"><path d="M20 6 9 17l-5-5" /></svg>Proveedor existente</span>
                                        : <span className="inline-flex items-center gap-1 text-[#e1251b]"><svg className="size-3.5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round"><path d="M12 5v14M5 12h14" /></svg>Nuevo proveedor</span>)
                                        : 'Busca uno existente o escribe un nombre nuevo'} />
                                <TextField label="Nº Lote del proveedor" placeholder="Ej.: 2611-A" value={ficha.lote_proveedor} onChange={campo('lote_proveedor')} />
                                <TextField label="Materia prima / Producto" placeholder="Ej: Isocianato / Envases" value={ficha.materia_prima} onChange={campo('materia_prima')} />
                                <TextField label="Nº Albarán / Factura / Pedido" placeholder="Ej.: ALB-48213" value={ficha.albaran} onChange={campo('albaran')} />
                                <TextField label="Cantidad recibida (Kg/L/Uds)" placeholder="Ej.: 1.000 kg" value={ficha.cantidad} onChange={campo('cantidad')} />
                            </div>
                        </section>

                        {/* 2 */}
                        <section className={tarjeta}>
                            <div className={cabecera}>
                                <span className={numero}>2</span>
                                <h2 className="text-[13px] font-semibold">Criterios de evaluación directa</h2>
                                <span className="text-sm text-[#71717a]">Puntuación de 0 a 10</span>
                            </div>
                            {/* Móvil: un bloque por criterio con botones − / + */}
                            <ul className="divide-y divide-[#f4f4f5] sm:hidden">
                                {CRITERIOS.map(c => {
                                    const v = ficha[c.clave]
                                    const poner = (n: number) => setFicha(f => f && { ...f, [c.clave]: Math.max(0, Math.min(10, n)) })
                                    return (
                                        <li key={c.clave} className="px-4 py-4">
                                            <p className="text-[14px] font-semibold"><span className="mr-1.5 text-[#a1a1aa]">{c.codigo}</span>{c.nombre}</p>
                                            <p className="mt-1 text-xs leading-relaxed text-[#71717a]">{c.definicion}</p>
                                            <div className="mt-3 flex items-center gap-3">
                                                <button type="button" aria-label={`Restar a ${c.nombre}`} disabled={v <= 0} onClick={() => poner(v - 1)} className="flex size-9 cursor-pointer items-center justify-center rounded-md border border-[#e4e4e7] bg-white text-[#111111] active:bg-[#f4f4f5] disabled:opacity-30">
                                                    <svg className="size-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round"><path d="M5 12h14" /></svg>
                                                </button>
                                                <div className="flex-1">
                                                    <div className="flex h-1.5 overflow-hidden rounded-full bg-[#f4f4f5]"><div className="h-full rounded-full bg-[#111111] transition-all" style={{ width: `${v * 10}%` }} /></div>
                                                </div>
                                                <span className="w-12 text-right text-base font-semibold tabular-nums">{v}<span className="text-xs font-medium text-[#a1a1aa]"> /10</span></span>
                                                <button type="button" aria-label={`Sumar a ${c.nombre}`} disabled={v >= 10} onClick={() => poner(v + 1)} className="flex size-9 cursor-pointer items-center justify-center rounded-md border border-[#e4e4e7] bg-white text-[#111111] active:bg-[#f4f4f5] disabled:opacity-30">
                                                    <svg className="size-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round"><path d="M12 5v14M5 12h14" /></svg>
                                                </button>
                                            </div>
                                        </li>
                                    )
                                })}
                            </ul>
                            <div className="overflow-x-auto max-sm:hidden">
                                <table className="w-full min-w-[720px] text-left text-[13px]">
                                    <thead className="bg-[#fafafa] text-xs font-semibold tracking-wide text-[#71717a] uppercase">
                                        <tr><th className="w-[8%] px-5 py-2.5">Cód.</th><th className="w-[32%] px-5 py-2.5">Parámetro de calidad concertada</th><th className="px-5 py-2.5">Definición del criterio de control</th><th className="w-[15%] px-5 py-2.5">Puntuación</th></tr>
                                    </thead>
                                    <tbody className="divide-y divide-[#f4f4f5] [&_td]:px-5 [&_td]:py-2.5 [&_td]:align-middle">
                                        {CRITERIOS.map(c => (
                                            <tr key={c.clave}>
                                                <td className="font-semibold">{c.codigo}</td>
                                                <td className="font-semibold">{c.nombre}</td>
                                                <td className="text-[#71717a]">{c.definicion}</td>
                                                <td>
                                                    <SelectField aria-label={`Puntuación de ${c.nombre}`} items={PUNTOS} getItemKey={i => i.id} getItemLabel={i => i.label}
                                                        value={String(ficha[c.clave])} onChange={k => k !== null && setFicha(f => f && { ...f, [c.clave]: Number(k) })} />
                                                </td>
                                            </tr>
                                        ))}
                                    </tbody>
                                </table>
                            </div>
                            <div className="flex flex-wrap items-center gap-x-4 gap-y-2 border-t border-[#e4e4e7] bg-[#fafafa] px-4 py-3 sm:px-5">
                                <span className="text-xs font-semibold tracking-wide text-[#71717a] uppercase max-sm:flex-1">Valoración total<span className="max-sm:hidden"> del suministro</span></span>
                                <div className="order-last h-2 w-full overflow-hidden rounded-full bg-[#e4e4e7] sm:hidden">
                                    <div className={'h-full rounded-full transition-all ' + (total >= 32 ? 'bg-[#2f9e5b]' : total >= 24 ? 'bg-[#e0a33a]' : 'bg-[#e1251b]')} style={{ width: `${(total / 40) * 100}%` }}></div>
                                </div>
                                <div className="ml-auto hidden h-2 w-40 sm:block overflow-hidden rounded-full bg-[#e4e4e7]">
                                    <div className="h-full rounded-full bg-[#e1251b] transition-all" style={{ width: `${(total / 40) * 100}%` }}></div>
                                </div>
                                <span className="text-base font-semibold tabular-nums">{total} <span className="text-sm font-medium text-[#71717a]">/ 40</span></span>
                            </div>
                        </section>

                        {/* 3 */}
                        <section className={tarjeta}>
                            <div className={cabecera}><span className={numero}>3</span><h2 className="text-[13px] font-semibold">Estado de aceptación del material</h2></div>
                            <div className="space-y-6 p-5">
                                <fieldset>
                                    <legend className="mb-2 text-[12.5px] font-medium">Dictamen final de recepción <span className="text-[#e1251b]">*</span></legend>
                                    <div className="sm:hidden"><Segmentado opciones={[{ id: 'Aceptado', label: 'Aceptado' }, { id: 'Rechazado', label: 'Rechazado' }]} valor={ficha.dictamen} onChange={campo('dictamen')} descripcion={ficha.dictamen === 'Aceptado' ? 'Pasa a stock de producción.' : ficha.dictamen === 'Rechazado' ? 'Se retiene en cuarentena.' : undefined} /></div>
                                    <div className="hidden gap-4 sm:grid sm:grid-cols-2">
                                        <label className="flex cursor-pointer items-center gap-3 rounded-md border border-[#e4e4e7] px-3 py-2 text-[13px] font-medium has-checked:border-[#111111] has-checked:bg-[#f4f4f5]">
                                            <input type="radio" name="dictamen" className="size-4 accent-[#111111]" checked={ficha.dictamen === 'Aceptado'} onChange={() => campo('dictamen')('Aceptado')} /> Aceptado (pasa a stock de producción)
                                        </label>
                                        <label className="flex cursor-pointer items-center gap-3 rounded-md border border-[#e4e4e7] px-3 py-2 text-[13px] font-medium has-checked:border-[#e1251b] has-checked:bg-[#fde9e8] has-checked:text-[#e1251b]">
                                            <input type="radio" name="dictamen" className="size-4 accent-[#e1251b]" checked={ficha.dictamen === 'Rechazado'} onChange={() => campo('dictamen')('Rechazado')} /> Rechazado (se retiene en cuarentena)
                                        </label>
                                    </div>
                                    {errores.dictamen && <p className="mt-2 text-[12px] text-[#b4231a]">{errores.dictamen}</p>}
                                </fieldset>
                                <TextareaField label="Observaciones o incidencias registradas durante la descarga" rows={3} placeholder="Indique si hay alguna observación relevante o desviaciones menores…" value={ficha.observaciones} onChange={campo('observaciones')} />
                                {ficha.created_at && <p className="text-xs text-[#71717a]">Evaluación registrada el {fechaCorta(ficha.created_at)}.</p>}
                            </div>
                        </section>
                    </div>

                    {/* Barra de guardado: siempre visible al pie mientras se rellena la ficha */}
                    <div className="barra-acciones max-sm:[&>button]:min-h-11 max-sm:[&>button]:grow max-sm:[&>button]:basis-[calc(50%-0.375rem)] max-sm:[&>button]:justify-center max-sm:[&>button]:text-[14px] max-sm:[&>button]:mr-0 sticky bottom-[calc(4rem+env(safe-area-inset-bottom))] lg:bottom-0 z-10 mt-6 flex items-center gap-3 rounded-md border border-[#e4e4e7] bg-white/95 px-5 py-3 backdrop-blur print:hidden">
                        <p className="mr-auto text-xs text-[#71717a] max-sm:hidden">Solo son obligatorios los campos con <span className="text-[#e1251b]">*</span>. El resto se puede completar más adelante.</p>
                        <button type="button" onClick={volver} className={btnSecundario}>Cancelar</button>
                        <button type="button" onClick={guardar} disabled={guardando} className={btnPrimario}>{guardando ? 'Guardando…' : 'Guardar'}</button>
                    </div>
                </>
            )}

            {error
                ? <Toast mensaje={error} tipo="error" onClose={() => setError('')} />
                : <Toast mensaje={aviso} onClose={() => setAviso('')} />}

            <ConfirmDialog
                open={confirmarBorrado}
                onOpenChange={setConfirmarBorrado}
                title={`¿Eliminar la recepción ${ficha?.numero_entrada ?? ''}?`}
                description={`Se eliminará la recepción ${ficha?.numero_entrada ?? ''}. Esta acción no se puede deshacer.`}
                confirmLabel="Eliminar recepción"
                cancelLabel="Cancelar"
                destructive
                onConfirm={eliminar}
            />
        </div>
    )
}
