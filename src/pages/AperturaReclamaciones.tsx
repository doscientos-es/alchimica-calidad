import { useEffect, useState } from 'react'
import Toast from '../components/Toast'
import { useOutletContext, useSearchParams } from 'react-router-dom'
import { AutocompleteCombobox, ConfirmDialog, Input, SearchField, SelectField, TextareaField, TextField } from '@doscientos/ui'
import { supabase } from '../lib/auth'
import { claseEstado, diasEntre, euros, fechaCorta, hoy, mensajeError, siguienteNumero, vacioANull, type ContextoApp } from '../lib/datos'
import { Segmentado } from '../components/Segmentado'
import { AnexoArchivos } from '../components/AnexoArchivos'
import { Nota } from '../components/Nota'
import { BUCKET_RECLAMACIONES, adjuntosVacios, rutaArchivo, type Adjuntos } from '../lib/anexos'
import { EnCabeceraSolo } from '../components/EnCabecera'

type Fila = { id: string; numero: string; fecha_recepcion: string | null; cliente: string | null; producto: string | null; motivo: string | null; estado: string; coste_total: number }
type Tramo = { fecha_envio: string; fecha_respuesta: string; notas: string }
const tramoVacio = (): Tramo => ({ fecha_envio: '', fecha_respuesta: '', notas: '' })

type Ficha = {
    id: string | null
    numero: string; fecha_recepcion: string; cliente: string; producto: string; lote: string; cantidad_afectada: string
    motivo: string; estado: string; descripcion: string
    anexo_ensayos: string; anexo_albaran: string; anexo_fotos: string; anexo_abono: string
    coste_producto: string; detalle_producto: string; coste_portes: string; detalle_portes: string; coste_personal: string; detalle_personal: string
    ventas_nombre: string | null; ventas_fecha: string | null
    area_nombre: string | null; area_fecha: string | null
    gerencia_nombre: string | null; gerencia_fecha: string | null
    circuito: Record<string, Tramo>
    adjuntos: Record<AnexoClave, Adjuntos>
    // Anexos añadidos (más allá de los 4 fijos) y los quitados, que se borran al guardar
    extras: Extra[]
    extrasQuitados: Extra[]
}
type Extra = { id: string | null; clave: string; titulo: string; nota: string; adjuntos: Adjuntos }

// Anexos: carpeta en Storage, campo de referencia en la tabla y título
type AnexoClave = 'ensayos' | 'albaran' | 'fotos' | 'abono'
const ANEXOS: { clave: AnexoClave; campo: 'anexo_ensayos' | 'anexo_albaran' | 'anexo_fotos' | 'anexo_abono'; titulo: string }[] = [
    { clave: 'ensayos', campo: 'anexo_ensayos', titulo: 'Anexo 1 · Informe de ensayos específicos' },
    { clave: 'albaran', campo: 'anexo_albaran', titulo: 'Anexo 2 · Copia del albarán de reposición' },
    { clave: 'fotos', campo: 'anexo_fotos', titulo: 'Anexo 3 · Fotografías / Evidencias en obra' },
    { clave: 'abono', campo: 'anexo_abono', titulo: 'Anexo 4 · Abono o factura rectificativa' },
]
const adjuntosFicha = () => ({ ensayos: adjuntosVacios(), albaran: adjuntosVacios(), fotos: adjuntosVacios(), abono: adjuntosVacios() })

const CIRCUITO = [
    { codigo: '1.0', tipologia: 'Mercancía equivocada / Preparación', destino: 'Almacén' },
    { codigo: '2.0', tipologia: 'Calidad material / Desviación lote', destino: 'Laboratorio' },
    { codigo: '3.0', tipologia: 'Inadecuación / Error prescripción', destino: 'Técnico' },
    { codigo: '4.0', tipologia: 'Daños transporte / Retraso envío', destino: 'Logística' },
    { codigo: '5.0', tipologia: 'Error facturación / Tarifas', destino: 'Administración' },
]
const ESTADOS = ['Abierta', 'En curso', 'Cerrada']

const fichaVacia = (numero = ''): Ficha => ({
    id: null, numero, fecha_recepcion: hoy(), cliente: '', producto: '', lote: '', cantidad_afectada: '',
    motivo: '', estado: 'Abierta', descripcion: '',
    anexo_ensayos: '', anexo_albaran: '', anexo_fotos: '', anexo_abono: '',
    coste_producto: '', detalle_producto: '', coste_portes: '', detalle_portes: '', coste_personal: '', detalle_personal: '',
    ventas_nombre: null, ventas_fecha: null, area_nombre: null, area_fecha: null, gerencia_nombre: null, gerencia_fecha: null,
    circuito: {}, adjuntos: adjuntosFicha(), extras: [], extrasQuitados: [],
})

export function AperturaReclamaciones() {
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

    const consultaLista = () => supabase!
        .from('reclamaciones')
        .select('id, numero, fecha_recepcion, cliente, producto, motivo, estado, coste_total')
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
        setFicha(fichaVacia(await siguienteNumero('reclamaciones', 'numero', 'RE')))
    }

    const abrir = async (id: string) => {
        if (!supabase) return
        setError(''); setAviso('')
        const { data, error } = await supabase.from('reclamaciones').select('*, reclamacion_circuito(*), reclamacion_anexos(*)').eq('id', id).single()
        if (error || !data) { setError(mensajeError(error)); setParams({}); return }
        if (params.get('id') !== id) setParams({ id })
        setErrores({})
        const circuito: Record<string, Tramo> = {}
        for (const t of data.reclamacion_circuito ?? []) circuito[t.codigo] = { fecha_envio: t.fecha_envio ?? '', fecha_respuesta: t.fecha_respuesta ?? '', notas: t.notas ?? '' }
        const texto = (v: unknown) => (v === null || v === undefined ? '' : String(v))
        // Archivos ya subidos de cada anexo
        const adjuntos = adjuntosFicha()
        await Promise.all(ANEXOS.map(async a => {
            const { data: lista } = await supabase!.storage.from(BUCKET_RECLAMACIONES).list(`${id}/${a.clave}`, { sortBy: { column: 'name', order: 'asc' } })
            adjuntos[a.clave].existentes = (lista ?? []).filter(o => o.id).map(o => ({ nombre: o.name, ruta: `${id}/${a.clave}/${o.name}` }))
        }))
        // Anexos añadidos, con sus archivos
        const filasExtra = ((data.reclamacion_anexos ?? []) as { id: string; titulo: string; nota: string | null; orden: number }[]).sort((a, b) => a.orden - b.orden)
        const extras: Extra[] = await Promise.all(filasExtra.map(async x => {
            const { data: lista } = await supabase!.storage.from(BUCKET_RECLAMACIONES).list(`${id}/${x.id}`, { sortBy: { column: 'name', order: 'asc' } })
            const existentes = (lista ?? []).filter(o => o.id).map(o => ({ nombre: o.name, ruta: `${id}/${x.id}/${o.name}` }))
            return { id: x.id, clave: x.id, titulo: x.titulo, nota: x.nota ?? '', adjuntos: { ...adjuntosVacios(), existentes } }
        }))
        setFicha({
            id: data.id, numero: data.numero, fecha_recepcion: texto(data.fecha_recepcion), cliente: texto(data.cliente), producto: texto(data.producto),
            lote: texto(data.lote), cantidad_afectada: texto(data.cantidad_afectada), motivo: texto(data.motivo), estado: data.estado, descripcion: texto(data.descripcion),
            anexo_ensayos: texto(data.anexo_ensayos), anexo_albaran: texto(data.anexo_albaran), anexo_fotos: texto(data.anexo_fotos), anexo_abono: texto(data.anexo_abono),
            coste_producto: Number(data.coste_producto) ? String(data.coste_producto) : '', detalle_producto: texto(data.detalle_producto),
            coste_portes: Number(data.coste_portes) ? String(data.coste_portes) : '', detalle_portes: texto(data.detalle_portes),
            coste_personal: Number(data.coste_personal) ? String(data.coste_personal) : '', detalle_personal: texto(data.detalle_personal),
            ventas_nombre: data.ventas_nombre, ventas_fecha: data.ventas_fecha, area_nombre: data.area_nombre, area_fecha: data.area_fecha,
            gerencia_nombre: data.gerencia_nombre, gerencia_fecha: data.gerencia_fecha,
            circuito, adjuntos, extras, extrasQuitados: [],
        })
    }

    // Abre la ficha indicada en ?id= (también con atrás/adelante del navegador)
    useEffect(() => {
        if (idUrl && ficha?.id !== idUrl) Promise.resolve().then(() => abrir(idUrl))
    }, [idUrl]) // eslint-disable-line react-hooks/exhaustive-deps

    // Clientes = proveedores registrados en Recepción de proveedores, con sus lotes
    const [recepciones, setRecepciones] = useState<{ proveedor: string; lote_proveedor: string | null; materia_prima: string | null }[]>([])
    useEffect(() => {
        supabase?.from('evaluaciones_proveedor').select('proveedor, lote_proveedor, materia_prima').order('fecha_recepcion', { ascending: false })
            .then(({ data }) => setRecepciones(data ?? []))
    }, [])
    const clientes = [...new Set(recepciones.map(r => r.proveedor.trim()).filter(Boolean))].sort((a, b) => a.localeCompare(b, 'es')).map(c => ({ id: c }))
    const lotesCliente = ficha ? [...new Map(recepciones
        .filter(r => r.lote_proveedor && r.proveedor.trim().toLowerCase() === ficha.cliente.trim().toLowerCase())
        .map(r => [r.lote_proveedor!, { id: r.lote_proveedor!, materia: r.materia_prima }])).values()] : []

    // Al abrir se ven todas las opciones; solo se filtra cuando escribes algo distinto de lo elegido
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
    const idFicha = ficha ? (ficha.id ? ficha.numero : 'Nueva') : null
    useEffect(() => {
        setFichaAbierta(idFicha ? { id: idFicha, volver } : null)
        return () => setFichaAbierta(null)
    }, [idFicha]) // eslint-disable-line react-hooks/exhaustive-deps
    // Al poner cualquier fecha del circuito, una reclamación Abierta pasa sola a En curso
    const tramo = (codigo: string, k: keyof Tramo, v: string) =>
        setFicha(f => f && {
            ...f,
            estado: k !== 'notas' && v && f.estado === 'Abierta' ? 'En curso' : f.estado,
            circuito: { ...f.circuito, [codigo]: { ...(f.circuito[codigo] ?? tramoVacio()), [k]: v } },
        })
    const botonNotas = (codigo: string, destino: string) => (
        <Nota titulo={destino} valor={ficha?.circuito[codigo]?.notas ?? ''} onChange={v => tramo(codigo, 'notas', v)} />
    )
    const importe = (v: string) => { const n = parseFloat(v.replace(',', '.')); return Number.isFinite(n) ? n : 0 }

    const guardar = async () => {
        if (!supabase || !ficha) return
        setError(''); setAviso('')
        const e: Record<string, string> = {}
        if (!ficha.numero.trim()) e.numero = 'Indica el número de reclamación.'
        if (!ficha.cliente.trim()) e.cliente = 'Indica el cliente o razón social.'
        for (const c of ['coste_producto', 'coste_portes', 'coste_personal'] as const) {
            if (ficha[c] !== '' && importe(ficha[c]) < 0) e[c] = 'El importe no puede ser negativo.'
        }
        setErrores(e)
        if (Object.values(e).some(Boolean)) { setError('Revisa los campos marcados.'); return }
        setGuardando(true)
        const datos = {
            numero: ficha.numero.trim(), fecha_recepcion: vacioANull(ficha.fecha_recepcion), cliente: vacioANull(ficha.cliente),
            producto: vacioANull(ficha.producto), lote: vacioANull(ficha.lote), cantidad_afectada: vacioANull(ficha.cantidad_afectada),
            motivo: vacioANull(ficha.motivo), estado: ficha.estado, descripcion: vacioANull(ficha.descripcion),
            anexo_ensayos: vacioANull(ficha.anexo_ensayos), anexo_albaran: vacioANull(ficha.anexo_albaran),
            anexo_fotos: vacioANull(ficha.anexo_fotos), anexo_abono: vacioANull(ficha.anexo_abono),
            coste_producto: importe(ficha.coste_producto), detalle_producto: vacioANull(ficha.detalle_producto),
            coste_portes: importe(ficha.coste_portes), detalle_portes: vacioANull(ficha.detalle_portes),
            coste_personal: importe(ficha.coste_personal), detalle_personal: vacioANull(ficha.detalle_personal),
            ventas_fecha: ficha.ventas_fecha, area_fecha: ficha.area_fecha, gerencia_fecha: ficha.gerencia_fecha,
        }
        const res = ficha.id
            ? await supabase.from('reclamaciones').update(datos).eq('id', ficha.id).select('id').single()
            : await supabase.from('reclamaciones').insert(datos).select('id').single()
        if (res.error || !res.data) { setGuardando(false); setError(mensajeError(res.error)); return }
        const id = res.data.id as string

        // Circuito: se guardan los tramos con alguna fecha o nota y se borran los vacíos
        const conDatos = CIRCUITO.filter(c => ficha.circuito[c.codigo]?.fecha_envio || ficha.circuito[c.codigo]?.fecha_respuesta || ficha.circuito[c.codigo]?.notas.trim())
        const sinDatos = CIRCUITO.filter(c => !conDatos.includes(c)).map(c => c.codigo)
        if (conDatos.length) {
            const { error } = await supabase.from('reclamacion_circuito').upsert(conDatos.map(c => {
                const t = ficha.circuito[c.codigo]
                return { reclamacion_id: id, codigo: c.codigo, destino: c.destino, fecha_envio: vacioANull(t.fecha_envio), fecha_respuesta: vacioANull(t.fecha_respuesta), dias: diasEntre(t.fecha_envio, t.fecha_respuesta), notas: vacioANull(t.notas) }
            }), { onConflict: 'reclamacion_id,codigo' })
            if (error) { setGuardando(false); setError(mensajeError(error)); return }
        }
        if (sinDatos.length) await supabase.from('reclamacion_circuito').delete().eq('reclamacion_id', id).in('codigo', sinDatos)

        // Anexos: se quitan los marcados y se suben los nuevos
        const fallos: string[] = []
        const almacen = supabase.storage.from(BUCKET_RECLAMACIONES)
        const archivos = async (carpeta: string, adj: Adjuntos, nombre: string) => {
            if (adj.borrar.length) {
                const { error } = await almacen.remove(adj.borrar)
                if (error) fallos.push(`no se han podido quitar archivos de «${nombre}»`)
            }
            for (const f of adj.nuevos) {
                const { error } = await almacen.upload(rutaArchivo(carpeta, f), f, { contentType: f.type || undefined })
                if (error) fallos.push(`${f.name} (${mensajeError(error)})`)
            }
        }
        for (const a of ANEXOS) await archivos(`${id}/${a.clave}`, ficha.adjuntos[a.clave], a.titulo)

        // Anexos añadidos: los quitados se borran (fila y archivos); el resto se crea o actualiza en su orden
        const quitados = ficha.extrasQuitados.filter(x => x.id)
        if (quitados.length) {
            await supabase.from('reclamacion_anexos').delete().in('id', quitados.map(x => x.id!))
            const rutas = quitados.flatMap(x => x.adjuntos.existentes.map(a => a.ruta))
            if (rutas.length) await almacen.remove(rutas)
        }
        for (const [i, x] of ficha.extras.entries()) {
            const fila = { titulo: x.titulo.trim() || `Anexo ${ANEXOS.length + i + 1}`, nota: vacioANull(x.nota), orden: i }
            const r = x.id
                ? await supabase.from('reclamacion_anexos').update(fila).eq('id', x.id).select('id').single()
                : await supabase.from('reclamacion_anexos').insert({ ...fila, reclamacion_id: id }).select('id').single()
            if (r.error || !r.data) { fallos.push(`anexo «${fila.titulo}» (${mensajeError(r.error)})`); continue }
            await archivos(`${id}/${r.data.id}`, x.adjuntos, fila.titulo)
        }

        setGuardando(false)
        const num = ficha.numero
        if (fallos.length) {
            // La reclamación está guardada: se reabre para que se vea qué archivos faltan
            await cargarLista()
            await abrir(id)
            setError(`Reclamación ${num} guardada, pero hay anexos o archivos que no se han podido guardar: ${fallos.join('; ')}.`)
            return
        }
        volver()
        await cargarLista()
        setAviso(`Reclamación ${num} guardada correctamente.`)
    }

    const eliminar = async () => {
        if (!supabase || !ficha?.id) return
        const { error } = await supabase.from('reclamaciones').delete().eq('id', ficha.id)
        setConfirmarBorrado(false)
        if (error) { setError(mensajeError(error)); return }
        // Se borran también sus archivos adjuntos
        const rutas = [...ANEXOS.flatMap(a => ficha.adjuntos[a.clave].existentes), ...[...ficha.extras, ...ficha.extrasQuitados].flatMap(x => x.adjuntos.existentes)].map(x => x.ruta)
        if (rutas.length) await supabase.storage.from(BUCKET_RECLAMACIONES).remove(rutas)
        volver()
        await cargarLista()
        setAviso('Reclamación eliminada.')
    }

    const total = ficha ? importe(ficha.coste_producto) + importe(ficha.coste_portes) + importe(ficha.coste_personal) : 0
    const visibles = (filas ?? []).filter(f => [f.numero, f.cliente, f.producto, f.motivo, f.estado].join(' ').toLowerCase().includes(busqueda.toLowerCase()))
    const btnPrimario = 'inline-flex cursor-pointer items-center gap-2 rounded-md bg-[#111111] px-3 py-1.5 text-[13px] font-medium text-white transition hover:bg-[#e1251b] disabled:cursor-default disabled:opacity-50'
    const btnSecundario = 'inline-flex cursor-pointer items-center gap-2 rounded-md border border-[#e4e4e7] bg-white px-3 py-1.5 text-[13px] font-medium text-[#111111] transition hover:border-[#111111]'
    const tarjeta = 'overflow-hidden rounded-md border border-[#e4e4e7] bg-white break-inside-avoid'
    const cabecera = 'flex items-center gap-3 border-b border-[#e4e4e7] px-5 py-3'
    const numero = 'flex size-5 items-center justify-center rounded-full bg-[#f4f4f5] text-[11px] font-semibold text-[#52525b]'
    const opcionesMotivo = [{ id: '-', label: 'Sin indicar' }, ...CIRCUITO.map(c => ({ id: c.tipologia, label: c.tipologia }))]

    return (
        <div className="w-full">
            {!ficha || (ficha.id !== null && ficha.id !== idUrl) ? (
                <>
                    {/* ---------- LISTADO ---------- */}
                    <div className="flex flex-wrap items-center justify-end gap-4 lg:hidden">
                        <h1 className="sr-only">Reclamaciones</h1>
                        <button type="button" onClick={nueva} className={btnPrimario}>
                            <svg className="size-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" aria-hidden="true"><path d="M12 5v14M5 12h14" /></svg>
                            Nueva reclamación
                        </button>
                    </div>
                    <EnCabeceraSolo>
                        <button type="button" onClick={nueva} className={btnPrimario}>
                            <svg className="size-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" aria-hidden="true"><path d="M12 5v14M5 12h14" /></svg>
                            Nueva reclamación
                        </button>
                    </EnCabeceraSolo>
                    <section className={'mt-6 lg:mt-0 ' + tarjeta}>
                        <div className="flex flex-wrap items-center justify-between gap-4 border-b border-[#e4e4e7] px-5 py-3">
                            <h2 className="text-[13px] font-semibold">Registro de reclamaciones</h2>
                            <SearchField aria-label="Buscar reclamación" placeholder="Buscar número, cliente, producto…" value={busqueda} onChange={setBusqueda} className="w-full sm:w-72" />
                        </div>
                        <div className="overflow-x-auto">
                            <table className="tabla-movil w-full min-w-[760px] text-left text-[13px]">
                                <thead className="bg-[#fafafa] text-xs font-semibold tracking-wide text-[#71717a] uppercase">
                                    <tr><th className="px-5 py-2.5">Número</th><th className="px-5 py-2.5">Fecha</th><th className="px-5 py-2.5">Cliente</th><th className="px-5 py-2.5">Producto</th><th className="px-5 py-2.5">Estado</th><th className="px-5 py-2.5 text-right">Coste</th><th className="px-5 py-2.5"></th></tr>
                                </thead>
                                <tbody className="divide-y divide-[#f4f4f5] [&_td]:px-5 [&_td]:py-2.5 [&_td]:align-middle">
                                    {filas === null ? (
                                        [0, 1, 2, 3].map(i => (
                                            <tr key={i} aria-hidden="true">{[24, 16, 32, 28, 14, 16, 4].map((w, j) => <td key={j}><span className="block h-3.5 animate-pulse rounded bg-[#f4f4f5]" style={{ width: w * 4 }} /></td>)}</tr>
                                        ))
                                    ) : visibles.length ? visibles.map(f => (
                                        <tr key={f.id} onClick={() => abrir(f.id)} className="cursor-pointer transition hover:bg-[#fafafa]">
                                            <td data-m="titulo" className="font-semibold">{f.numero}</td>
                                            <td data-m="meta">{fechaCorta(f.fecha_recepcion)}</td>
                                            <td data-m="meta">{f.cliente || '—'}</td>
                                            <td data-m="meta">{f.producto || '—'}</td>
                                            <td data-m="estado"><span className={claseEstado(f.estado)}>{f.estado}</span></td>
                                            <td data-m="meta" className="text-right font-medium tabular-nums">{euros(Number(f.coste_total))}</td>
                                            <td data-m="oculto" className="text-right text-[#71717a]" aria-hidden="true">›</td>
                                        </tr>
                                    )) : (
                                        <tr><td colSpan={7} className="py-12! text-center">
                                            {filas.length ? (
                                                <>
                                                    <p className="font-medium">Ninguna reclamación coincide con la búsqueda.</p>
                                                    <button type="button" onClick={() => setBusqueda('')} className="mt-2 cursor-pointer text-sm text-[#e1251b] hover:underline">Limpiar búsqueda</button>
                                                </>
                                            ) : (
                                                <>
                                                    <p className="font-medium">Aún no hay reclamaciones.</p>
                                                    <p className="mt-1 text-sm text-[#71717a]">Las reclamaciones aparecen aquí cuando se registran.</p>
                                                    <button type="button" onClick={nueva} className={btnPrimario + ' mt-4'}>Nueva reclamación</button>
                                                </>
                                            )}
                                        </td></tr>
                                    )}
                                </tbody>
                                {filas !== null && visibles.length > 0 && (
                                    <tfoot className="border-t border-[#e4e4e7] bg-[#fafafa] text-sm">
                                        <tr><td data-m="titulo" colSpan={5} className="px-5 py-2.5 font-medium">Total ({visibles.length} {visibles.length === 1 ? 'reclamación' : 'reclamaciones'})</td><td data-m="estado" className="px-5 py-2.5 text-right font-semibold tabular-nums">{euros(visibles.reduce((t, f) => t + Number(f.coste_total), 0))}</td><td /></tr>
                                    </tfoot>
                                )}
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
                                <h1 className="text-lg font-semibold tracking-tight">{ficha.id ? (ficha.cliente || ficha.numero) : 'Nueva reclamación'}</h1>
                                <span className={claseEstado(ficha.estado)}>{ficha.estado}</span>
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
                    <h1 className="hidden text-xl font-semibold print:block">ALCHIBESA · Ficha operativa de reclamación {ficha.numero}</h1>
                    

                    <div className="mt-6 space-y-6">
                        {/* 1 */}
                        <section className={tarjeta}>
                            <div className={cabecera}><span className={numero}>1</span><h2 className="text-[13px] font-semibold">Registro comercial (Ventas)</h2></div>
                            <div className="grid gap-x-6 gap-y-5 p-5 sm:grid-cols-2">
                                <TextField label="Nº Reclamación" placeholder="RE-2026-001" required errorMessage={errores.numero} value={ficha.numero} onChange={campo('numero')} />
                                <TextField label="Fecha recepción" type="date" value={ficha.fecha_recepcion} onChange={campo('fecha_recepcion')} />
                                <AutocompleteCombobox label={<><span>Cliente / Razón social</span><span aria-hidden="true" className="text-destructive ml-0.5">*</span><span className="sr-only"> (obligatorio)</span></>} placeholder="Buscar cliente…" isRequired allowsCustomValue
                                    errorMessage={errores.cliente} isInvalid={!!errores.cliente} emptyState="Ningún cliente coincide. Puedes escribir uno nuevo."
                                    menuTrigger="focus" filterMode="external" items={filtrar(clientes, ficha.cliente)} getItemKey={c => c.id} getItemLabel={c => c.id}
                                    inputValue={ficha.cliente} onInputChange={v => { if (v !== ficha.cliente) { campo('cliente')(v); if (ficha.lote) campo('lote')('') } }}
                                    value={clientes.some(c => c.id === ficha.cliente) ? ficha.cliente : null} onChange={k => k !== null && campo('cliente')(String(k))} />
                                <AutocompleteCombobox label="Nº Lote" allowsCustomValue placeholder={ficha.cliente ? (lotesCliente.length ? 'Buscar lote del cliente…' : 'Este cliente no tiene lotes registrados') : 'Elige antes el cliente'}
                                    isDisabled={!ficha.cliente.trim()} emptyState="Ningún lote de este cliente coincide."
                                    menuTrigger="focus" filterMode="external" items={filtrar(lotesCliente, ficha.lote)} getItemKey={l => l.id} getItemLabel={l => l.id}
                                    renderItem={l => <span className="flex flex-col"><span>{l.id}</span>{l.materia && <span className="text-xs text-[#71717a]">{l.materia}</span>}</span>}
                                    inputValue={ficha.lote} onInputChange={campo('lote')}
                                    value={lotesCliente.some(l => l.id === ficha.lote) ? ficha.lote : null}
                                    onChange={(k, l) => { if (k === null) return; campo('lote')(String(k)); if (!ficha.producto && l?.materia) campo('producto')(l.materia) }} />
                                <TextField label="Producto / Referencia" placeholder="Ej.: Poliurea 2K · REF-2040" value={ficha.producto} onChange={campo('producto')} />
                                <TextField label="Cantidad afectada" placeholder="Ej.: 12 cubos de 20 kg" value={ficha.cantidad_afectada} onChange={campo('cantidad_afectada')} />
                                <div className="sm:hidden"><Segmentado label="Estado" opciones={ESTADOS.map(e => ({ id: e, label: e }))} valor={ficha.estado} onChange={campo('estado')} /></div>
                                <SelectField className="max-sm:hidden" label="Estado" items={ESTADOS.map(e => ({ id: e, label: e }))} getItemKey={i => i.id} getItemLabel={i => i.label} value={ficha.estado} onChange={k => k !== null && campo('estado')(String(k))} />
                                <SelectField label="Motivo" items={opcionesMotivo} getItemKey={i => i.id} getItemLabel={i => i.label} value={ficha.motivo || '-'} onChange={k => campo('motivo')(k === null || k === '-' ? '' : String(k))} />
                                <TextareaField label="Descripción de la incidencia" placeholder="Qué ha pasado, dónde y cómo lo ha detectado el cliente…" className="sm:col-span-2" rows={3} value={ficha.descripcion} onChange={campo('descripcion')} />
                            </div>
                        </section>

                        {/* 2 */}
                        <section className={tarjeta}>
                            <div className={cabecera}><span className={numero}>2</span><h2 className="text-[13px] font-semibold">Circuito técnico por departamento y tiempos</h2></div>
                            {/* Móvil: un bloque por departamento */}
                            <ul className="divide-y divide-[#f4f4f5] sm:hidden">
                                {CIRCUITO.map(c => {
                                    const t = ficha.circuito[c.codigo] ?? tramoVacio()
                                    const dias = diasEntre(t.fecha_envio, t.fecha_respuesta)
                                    return (
                                        <li key={c.codigo} className="px-4 py-4">
                                            <div className="flex items-start justify-between gap-3">
                                                <p className="text-[14px] leading-snug font-semibold"><span className="mr-1.5 text-[#a1a1aa]">{c.codigo}</span>{c.tipologia}</p>
                                                <span className="shrink-0 rounded-full bg-[#f4f4f5] px-2 py-0.5 text-xs font-medium text-[#52525b]">{c.destino}</span>
                                            </div>
                                            <div className="mt-3 grid grid-cols-2 gap-2">
                                                <label className="block">
                                                    <span className="mb-1 block text-xs text-[#71717a]">Envío</span>
                                                    <Input type="date" aria-label={`Fecha de envío a ${c.destino}`} value={t.fecha_envio} onChange={e => tramo(c.codigo, 'fecha_envio', e.target.value)} />
                                                </label>
                                                <label className="block">
                                                    <span className="mb-1 block text-xs text-[#71717a]">Respuesta</span>
                                                    <Input type="date" aria-label={`Fecha de respuesta de ${c.destino}`} value={t.fecha_respuesta} onChange={e => tramo(c.codigo, 'fecha_respuesta', e.target.value)} />
                                                </label>
                                            </div>
                                            {dias !== null && dias !== undefined && <p className="mt-2 text-xs text-[#71717a]">Resuelto en <span className="font-semibold text-[#111111] tabular-nums">{dias} {dias === 1 ? 'día' : 'días'}</span></p>}
                                            <div className="mt-2 flex items-center gap-2">
                                                {botonNotas(c.codigo, c.destino)}
                                                {t.notas && <p className="min-w-0 truncate text-xs text-[#71717a]">{t.notas}</p>}
                                            </div>
                                        </li>
                                    )
                                })}
                            </ul>
                            <div className="overflow-x-auto max-sm:hidden">
                                <table className="w-full min-w-[760px] text-left text-[13px]">
                                    <thead className="bg-[#fafafa] text-xs font-semibold tracking-wide text-[#71717a] uppercase">
                                        <tr><th className="w-[8%] px-5 py-2.5">Cód.</th><th className="px-5 py-2.5">Tipología</th><th className="px-5 py-2.5">Destino</th><th className="w-[18%] px-5 py-2.5">Fecha envío</th><th className="w-[18%] px-5 py-2.5">Fecha resp.</th><th className="w-[9%] px-5 py-2.5 text-right">Días</th><th className="px-5 py-2.5"><span className="sr-only">Notas</span></th></tr>
                                    </thead>
                                    <tbody className="divide-y divide-[#f4f4f5] [&_td]:px-5 [&_td]:py-2.5 [&_td]:align-middle">
                                        {CIRCUITO.map(c => {
                                            const t = ficha.circuito[c.codigo] ?? tramoVacio()
                                            const dias = diasEntre(t.fecha_envio, t.fecha_respuesta)
                                            return (
                                                <tr key={c.codigo}>
                                                    <td className="font-semibold">{c.codigo}</td>
                                                    <td>{c.tipologia}</td>
                                                    <td><span className="rounded-full bg-[#f4f4f5] px-2 py-0.5 text-xs font-medium text-[#52525b]">{c.destino}</span></td>
                                                    <td><Input type="date" aria-label={`Fecha de envío a ${c.destino}`} value={t.fecha_envio} onChange={e => tramo(c.codigo, 'fecha_envio', e.target.value)} /></td>
                                                    <td><Input type="date" aria-label={`Fecha de respuesta de ${c.destino}`} value={t.fecha_respuesta} onChange={e => tramo(c.codigo, 'fecha_respuesta', e.target.value)} /></td>
                                                    <td className="text-right font-semibold tabular-nums">{dias ?? '—'}</td>
                                                    <td className="w-10 text-right">{botonNotas(c.codigo, c.destino)}</td>
                                                </tr>
                                            )
                                        })}
                                    </tbody>
                                </table>
                            </div>
                            <p className="border-t border-[#f4f4f5] px-5 py-2.5 text-xs text-[#71717a]">Los días se calculan solos a partir de las dos fechas.</p>
                        </section>

                        {/* 3 */}
                        <section className={tarjeta}>
                            <div className={cabecera}>
                                <span className={numero}>3</span><h2 className="text-[13px] font-semibold">Documentación anexa vinculada</h2>
                                <span className="text-sm text-[#71717a]">{ANEXOS.length + ficha.extras.length} anexos</span>
                            </div>
                            <div className="grid gap-4 p-5 sm:grid-cols-2">
                                {ANEXOS.map((a, i) => (
                                    <AnexoArchivos key={a.clave} numero={i + 1} titulo={a.titulo.split(' · ')[1]} valor={ficha.adjuntos[a.clave]}
                                        onChange={v => setFicha(f => f && { ...f, adjuntos: { ...f.adjuntos, [a.clave]: v } })}
                                        nota={ficha[a.campo]} onNota={campo(a.campo)} />
                                ))}
                                {ficha.extras.map((x, i) => {
                                    const cambiar = (c: Partial<Extra>) => setFicha(f => f && { ...f, extras: f.extras.map(e => (e.clave === x.clave ? { ...e, ...c } : e)) })
                                    return (
                                        <AnexoArchivos key={x.clave} numero={ANEXOS.length + i + 1} titulo={x.titulo} onTitulo={v => cambiar({ titulo: v })}
                                            valor={x.adjuntos} onChange={v => cambiar({ adjuntos: v })} nota={x.nota} onNota={v => cambiar({ nota: v })}
                                            onQuitar={() => setFicha(f => f && { ...f, extras: f.extras.filter(e => e.clave !== x.clave), extrasQuitados: [...f.extrasQuitados, x] })} />
                                    )
                                })}
                                <button type="button" onClick={() => setFicha(f => f && { ...f, extras: [...f.extras, { id: null, clave: crypto.randomUUID(), titulo: '', nota: '', adjuntos: adjuntosVacios() }] })}
                                    className="flex min-h-32 cursor-pointer flex-col items-center justify-center gap-1.5 rounded-md border border-dashed border-[#d4d4d8] text-[13px] font-medium text-[#71717a] transition hover:border-[#111111] hover:bg-[#fafafa] hover:text-[#111111] print:hidden">
                                    <span className="flex size-7 items-center justify-center rounded-full bg-[#f4f4f5]"><svg className="size-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" aria-hidden="true"><path d="M12 5v14M5 12h14" /></svg></span>
                                    Añadir anexo
                                </button>
                            </div>
                        </section>

                        {/* 4 */}
                        <section className={tarjeta}>
                            <div className={cabecera}><span className={numero}>4</span><h2 className="text-[13px] font-semibold">Valoración del coste económico</h2></div>
                            <div className="grid gap-x-6 gap-y-5 p-5 sm:grid-cols-[minmax(0,14rem)_1fr]">
                                <TextField label="Producto repuesto o destruido" type="number" min="0" step="0.01" suffix="€" inputMode="decimal" placeholder="0,00" errorMessage={errores.coste_producto} value={ficha.coste_producto} onChange={campo('coste_producto')} />
                                <TextField label="Detalle / Justificación" value={ficha.detalle_producto} placeholder="Ej.: Reposición de 12 cubos" onChange={campo('detalle_producto')} />
                                <TextField label="Portes y logística inversa" type="number" min="0" step="0.01" suffix="€" inputMode="decimal" placeholder="0,00" errorMessage={errores.coste_portes} value={ficha.coste_portes} onChange={campo('coste_portes')} />
                                <TextField label="Detalle / Justificación" value={ficha.detalle_portes} placeholder="Ej.: Recogida y nuevo envío" onChange={campo('detalle_portes')} />
                                <TextField label="Horas de personal / Desplazamientos" type="number" min="0" step="0.01" suffix="€" inputMode="decimal" placeholder="0,00" errorMessage={errores.coste_personal} value={ficha.coste_personal} onChange={campo('coste_personal')} />
                                <TextField label="Detalle / Justificación" value={ficha.detalle_personal} placeholder="Ej.: Visita técnica a obra, 3 h" onChange={campo('detalle_personal')} />
                            </div>
                            <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[#e4e4e7] bg-[#fafafa] px-5 py-3">
                                <span className="text-xs font-semibold tracking-wide text-[#71717a] uppercase">Impacto económico total de la reclamación</span>
                                <span className="text-base font-semibold tabular-nums">{euros(total)}</span>
                            </div>
                        </section>

                        {/* 5 */}
                        <section className={tarjeta}>
                            <div className={cabecera}><span className={numero}>5</span><h2 className="text-[13px] font-semibold">Validación, autorización y cierre de expediente</h2></div>
                            <div className="grid gap-x-6 gap-y-5 p-5 md:grid-cols-3">
                                {([['ventas', 'Responsable de ventas'], ['area', 'Responsable de área'], ['gerencia', 'Gerencia / Calidad']] as const).map(([clave, titulo]) => {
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
                                            <button type="button" className={btnSecundario + ' mt-auto self-start print:hidden'} onClick={() => setFicha(f => f && { ...f, [`${clave}_fecha`]: fecha ? null : hoy(), [`${clave}_nombre`]: null })}>
                                                {fecha ? 'Retirar conformidad' : 'Dar conformidad'}
                                            </button>
                                        </div>
                                    )
                                })}
                            </div>
                            <p className="border-t border-[#f4f4f5] px-5 py-2.5 text-xs text-[#71717a] print:hidden">La conformidad queda registrada con tu usuario y la fecha del día al guardar.</p>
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
                title={`¿Eliminar la reclamación ${ficha?.numero ?? ''}?`}
                description={`Se eliminarán la reclamación ${ficha?.numero ?? ''}${ficha?.cliente ? ' (' + ficha.cliente + ')' : ''} y su circuito por departamentos. Esta acción no se puede deshacer.`}
                confirmLabel="Eliminar reclamación"
                cancelLabel="Cancelar"
                destructive
                onConfirm={eliminar}
            />
        </div>
    )
}
