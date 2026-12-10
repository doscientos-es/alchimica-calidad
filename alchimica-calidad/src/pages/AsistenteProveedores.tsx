import { useEffect, useState } from 'react'
import { Link, useOutletContext, useSearchParams } from 'react-router-dom'
import { ConfirmDialog, SearchField, SelectField, TextareaField, TextField } from '@doscientos/ui'
import { supabase } from '../lib/auth'
import { claseEstado, fechaCorta, hoy, mensajeError, siguienteNumero, vacioANull, type ContextoApp } from '../lib/datos'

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
    const { perfil } = useOutletContext<ContextoApp>()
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
        if (idUrl) setParams({})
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

    const campo = (k: keyof Ficha) => (v: string) => {
        setFicha(f => f && { ...f, [k]: v })
        if (errores[k]) setErrores(e => ({ ...e, [k]: '' }))
    }
    const volver = () => { setFicha(null); setError(''); setAviso(''); setParams({}) }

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
    const btnPrimario = 'inline-flex cursor-pointer items-center gap-2 rounded-md bg-[#111111] px-3 py-1.5 text-[13px] font-medium text-white transition hover:bg-[#e1251b] disabled:cursor-default disabled:opacity-50'
    const btnSecundario = 'inline-flex cursor-pointer items-center gap-2 rounded-md border border-[#e4e4e7] bg-white px-3 py-1.5 text-[13px] font-medium text-[#111111] transition hover:border-[#111111]'
    const tarjeta = 'overflow-hidden rounded-md border border-[#e4e4e7] bg-white break-inside-avoid'
    const cabecera = 'flex flex-wrap items-center gap-3 border-b border-[#e4e4e7] px-5 py-3'
    const numero = 'flex size-5 items-center justify-center rounded-full bg-[#f4f4f5] text-[11px] font-semibold text-[#52525b]'

    return (
        <div className="w-full">
            {!ficha || (ficha.id !== null && ficha.id !== idUrl) ? (
                <>
                    {/* ---------- LISTADO ---------- */}
                    <div className="flex flex-wrap items-center justify-between gap-4">
                        <h1 className="text-lg font-semibold tracking-tight">Recepción de proveedores</h1>
                        <button type="button" onClick={nueva} className={btnPrimario}>
                            <svg className="size-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" aria-hidden="true"><path d="M12 5v14M5 12h14" /></svg>
                            Nueva recepción
                        </button>
                    </div>
                    {error && <p role="alert" className="mt-6 rounded-md bg-[#fde9e8] px-4 py-2.5 text-[13px] text-[#b4231a]">{error}</p>}
                    {aviso && <p role="status" className="mt-6 rounded-md bg-[#e8f5ec] px-4 py-2.5 text-[13px] text-[#166534]">{aviso}</p>}
                    <section className={'mt-6 ' + tarjeta}>
                        <div className="flex flex-wrap items-center justify-between gap-4 border-b border-[#e4e4e7] px-5 py-3">
                            <h2 className="text-[13px] font-semibold">Registro de recepciones</h2>
                            <SearchField aria-label="Buscar recepción" placeholder="Buscar entrada, proveedor, material…" value={busqueda} onChange={setBusqueda} className="w-full sm:w-72" />
                        </div>
                        <div className="overflow-x-auto">
                            <table className="w-full min-w-[760px] text-left text-[13px]">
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
                                            <td className="font-semibold">{f.numero_entrada}</td>
                                            <td>{fechaCorta(f.fecha_recepcion)}</td>
                                            <td>{f.proveedor}</td>
                                            <td>{f.materia_prima || '—'}</td>
                                            <td className="text-right font-medium tabular-nums">{f.puntuacion_total} <span className="text-[#71717a]">/ 40</span></td>
                                            <td><span className={claseEstado(f.dictamen)}>{f.dictamen ?? 'Sin dictamen'}</span></td>
                                            <td className="text-right text-[#71717a]" aria-hidden="true">›</td>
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
                </>
            ) : (
                <>
                    {/* ---------- FICHA ---------- */}
                    <div className="flex flex-wrap items-center justify-between gap-4 print:hidden">
                        <div>
                            <nav aria-label="Ruta" className="flex items-center gap-1.5 text-xs text-[#71717a]">
                                <Link to="/proveedores" onClick={volver} className="hover:text-[#111111]">Recepciones</Link>
                                <span aria-hidden="true">/</span>
                                <span className="text-[#111111]">{ficha.id ? ficha.numero_entrada : 'Nueva'}</span>
                            </nav>
                            <div className="mt-1 flex flex-wrap items-center gap-3">
                                <h1 className="text-lg font-semibold tracking-tight">{ficha.id ? ficha.proveedor || ficha.numero_entrada : 'Nueva recepción'}</h1>
                                <span className={claseEstado(ficha.dictamen || null)}>{ficha.dictamen || 'Sin dictamen'}</span>
                            </div>
                        </div>
                        <div className="flex flex-wrap gap-2">
                            {ficha.id && <button type="button" onClick={() => window.print()} className={btnSecundario}>Imprimir / PDF</button>}
                            {ficha.id && esAdmin && <button type="button" onClick={() => setConfirmarBorrado(true)} className={btnSecundario + ' text-[#e1251b] hover:border-[#e1251b]'}>Eliminar</button>}
                        </div>
                    </div>
                    <h1 className="hidden text-xl font-semibold print:block">ALCHIBESA · Recepción y evaluación de proveedor {ficha.numero_entrada}</h1>
                    {error && <p role="alert" className="mt-6 rounded-md bg-[#fde9e8] px-4 py-2.5 text-[13px] text-[#b4231a] print:hidden">{error}</p>}
                    {aviso && <p role="status" className="mt-6 rounded-md bg-[#e8f5ec] px-4 py-2.5 text-[13px] text-[#166534] print:hidden">{aviso}</p>}

                    <div className="mt-6 space-y-6">
                        {/* 1 */}
                        <section className={tarjeta}>
                            <div className={cabecera}><span className={numero}>1</span><h2 className="text-[13px] font-semibold">Datos del suministro y albarán</h2></div>
                            <div className="grid gap-x-6 gap-y-5 p-5 sm:grid-cols-2">
                                <TextField label="Nº Registro entrada" placeholder="ENT-2026-001" required errorMessage={errores.numero_entrada} value={ficha.numero_entrada} onChange={campo('numero_entrada')} />
                                <TextField label="Fecha de recepción" type="date" value={ficha.fecha_recepcion} onChange={campo('fecha_recepcion')} />
                                <TextField label="Proveedor / Fabricante origen" placeholder="Ej.: Química del Vallès, S.A." required errorMessage={errores.proveedor} value={ficha.proveedor} onChange={campo('proveedor')} />
                                <TextField label="Materia prima / Producto" placeholder="Ej: Isocianato / Envases" value={ficha.materia_prima} onChange={campo('materia_prima')} />
                                <TextField label="Nº Lote del proveedor" placeholder="Ej.: 2611-A" value={ficha.lote_proveedor} onChange={campo('lote_proveedor')} />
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
                            <div className="overflow-x-auto">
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
                            <div className="flex flex-wrap items-center gap-4 border-t border-[#e4e4e7] bg-[#fafafa] px-5 py-3">
                                <span className="text-xs font-semibold tracking-wide text-[#71717a] uppercase">Valoración total del suministro</span>
                                <div className="ml-auto h-2 w-40 overflow-hidden rounded-full bg-[#e4e4e7]">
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
                                    <div className="grid gap-4 sm:grid-cols-2">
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
                    <div className="sticky bottom-0 z-10 mt-6 flex items-center gap-3 rounded-md border border-[#e4e4e7] bg-white/95 px-5 py-3 backdrop-blur print:hidden">
                        {error ? <p role="alert" className="mr-auto text-xs font-medium text-[#b4231a]">{error}</p> : <p className="mr-auto text-xs text-[#71717a]">Solo son obligatorios los campos con <span className="text-[#e1251b]">*</span>. El resto se puede completar más adelante.</p>}
                        <button type="button" onClick={volver} className={btnSecundario}>Cancelar</button>
                        <button type="button" onClick={guardar} disabled={guardando} className={btnPrimario}>{guardando ? 'Guardando…' : 'Guardar'}</button>
                    </div>
                </>
            )}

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
