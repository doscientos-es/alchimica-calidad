import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { AutocompleteCombobox, SelectField } from '@doscientos/ui'
import { supabase } from '../lib/auth'
import { fechaCorta, mensajeError } from '../lib/datos'

type Cambio = { campo: string; antes: unknown; despues: unknown }
type Entrada = {
    id: number; created_at: string; tipo: 'Lote' | 'No conformidad'; registro_id: string
    referencia: string | null; accion: 'Creado' | 'Modificado' | 'Eliminado'; cambios: Cambio[]; usuario: string | null
}
type Opcion = { id: string; label: string; detalle?: string }

const ETIQUETAS: Record<string, string> = {
    // Lotes
    producto_id: 'Producto', numero: 'Número', fecha_fabricacion: 'Fecha de fabricación', fabricante: 'Fabricante', tecnico: 'Técnico',
    decision: 'Decisión', responsable: 'Responsable', fecha_revision: 'Fecha de revisión', observaciones: 'Observaciones',
    // No conformidades
    fecha_apertura: 'Fecha de apertura', area: 'Área', reclamacion_id: 'Reclamación', origen: 'Origen', descripcion: 'Descripción',
    causa_raiz: 'Causa raíz', fecha_verificacion: 'Fecha de verificación', eficaz: 'Eficaz', evidencias: 'Evidencias',
    area_fecha: 'Conformidad del área', calidad_fecha: 'Conformidad de Calidad', lote_id: 'Lote',
}
const etiqueta = (campo: string) =>
    campo.startsWith('ensayo:') ? 'Ensayo ' + campo.slice(7)
        : campo.startsWith('accion:') ? 'Acción correctora ' + campo.slice(7)
            : ETIQUETAS[campo] ?? campo

const valor = (v: unknown) => {
    if (v === null || v === undefined || v === '') return '—'
    if (typeof v === 'boolean') return v ? 'Sí' : 'No'
    const s = String(v)
    return /^\d{4}-\d{2}-\d{2}$/.test(s) ? fechaCorta(s) : s
}
const hora = (iso: string) => new Date(iso).toLocaleTimeString('es-ES', { hour: '2-digit', minute: '2-digit' })
const fecha = (iso: string) => new Date(iso).toLocaleDateString('es-ES', { day: '2-digit', month: '2-digit', year: 'numeric' })
const NOMBRE_ACCION = { Creado: 'Creado', Modificado: 'Modificado', Eliminado: 'Eliminado' } as const
const enlace = (e: Entrada) => e.tipo === 'Lote' ? `/control-calidad?tab=lotes&lote=${e.registro_id}` : `/no-conformidad?id=${e.registro_id}`

const POR_PAGINA = 100
const TODOS = '*'
const OPCIONES_TIPO = [{ id: TODOS, label: 'Todos' }, { id: 'Lote', label: 'Lotes' }, { id: 'No conformidad', label: 'No conformidades' }]
const OPCIONES_ACCION = [{ id: TODOS, label: 'Todas' }, { id: 'Creado', label: 'Creado' }, { id: 'Modificado', label: 'Modificado' }, { id: 'Eliminado', label: 'Eliminado' }]
const OPCIONES_PERIODO = [{ id: TODOS, label: 'Todo' }, { id: 'hoy', label: 'Hoy' }, { id: '7', label: 'Últimos 7 días' }, { id: '30', label: 'Últimos 30 días' }, { id: 'anio', label: 'Este año' }]
const diaLocal = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
/** Primer día (AAAA-MM-DD) del periodo elegido, o '' si es "Todo". */
function inicioPeriodo(periodo: string) {
    if (periodo === TODOS) return ''
    const d = new Date()
    if (periodo === 'anio') return `${d.getFullYear()}-01-01`
    d.setDate(d.getDate() - (periodo === 'hoy' ? 0 : periodo === '7' ? 6 : 29))
    return diaLocal(d)
}

/** Historial de cambios de lotes y no conformidades, lo más reciente arriba. */
export function HistorialCalidad({ producto, onQuitarProducto }: {
    /** Si se indica, solo se ven los lotes del producto y sus no conformidades. */
    producto: { id: string; nombre: string } | null
    onQuitarProducto: () => void
}) {
    // Lotes y no conformidades del producto (ids) para el filtro por producto
    const [delProducto, setDelProducto] = useState<{ id: string; ids: Set<string> } | null>(null)
    const productoId = producto?.id ?? null
    useEffect(() => {
        if (!supabase || !productoId) return
        let vivo = true
        ;(async () => {
            const { data: lotes } = await supabase!.from('lotes').select('id').eq('producto_id', productoId)
            const loteIds = (lotes ?? []).map(l => l.id as string)
            const { data: ncs } = await supabase!.from('no_conformidades').select('id')
                .or(`producto_id.eq.${productoId}${loteIds.length ? `,lote_id.in.(${loteIds.join(',')})` : ''}`)
            if (vivo) setDelProducto({ id: productoId, ids: new Set([...loteIds, ...(ncs ?? []).map(n => n.id as string)]) })
        })()
        return () => { vivo = false }
    }, [productoId])
    const idsProducto = productoId && delProducto?.id === productoId ? delProducto.ids : null

    const [entradas, setEntradas] = useState<Entrada[] | null>(null)
    const [error, setError] = useState('')
    const [texto, setTexto] = useState('')
    const [elegido, setElegido] = useState<string | null>(null)
    const [mostrar, setMostrar] = useState(POR_PAGINA)
    const [tipo, setTipo] = useState<string>(TODOS)
    const [accion, setAccion] = useState<string>(TODOS)
    const [usuario, setUsuario] = useState<string>(TODOS)
    const [periodo, setPeriodo] = useState<string>(TODOS)

    useEffect(() => {
        supabase?.from('historial').select('*').order('created_at', { ascending: false }).order('id', { ascending: false }).limit(2000)
            .then(({ data, error }) => {
                if (error) { setError(mensajeError(error)); setEntradas([]); return }
                setEntradas((data ?? []) as Entrada[])
            })
    }, [])

    // Opciones del filtro: todos los lotes, todas las NC y cada lote o NC con historial
    const registros = new Map<string, Opcion>()
    const delFiltroProducto = (e: Entrada) => !productoId || !!idsProducto?.has(e.registro_id)
    for (const e of (entradas ?? []).filter(delFiltroProducto)) {
        const id = `${e.tipo}|${e.registro_id}`
        if (!registros.has(id)) registros.set(id, { id, label: `${e.tipo === 'Lote' ? 'Lote' : 'NC'} ${e.referencia ?? '—'}`, detalle: e.accion === 'Eliminado' ? 'Eliminado' : undefined })
    }
    const opciones: Opcion[] = [...registros.values()]
        .filter(o => tipo === TODOS || o.id.startsWith(tipo + '|'))
        .sort((a, b) => a.label.localeCompare(b.label, 'es', { numeric: true }))
    const q = texto.trim().toLowerCase()
    const opcionElegida = opciones.find(o => o.id === elegido)
    const opcionesVisibles = !q || opcionElegida?.label.toLowerCase() === q ? opciones : opciones.filter(o => o.label.toLowerCase().includes(q))
    const usuarios = [...new Set((entradas ?? []).map(e => e.usuario || 'Sistema'))].sort((a, b) => a.localeCompare(b, 'es'))

    const hayFiltros = !!texto || tipo !== TODOS || accion !== TODOS || usuario !== TODOS || periodo !== TODOS || !!productoId
    const limpiar = () => { setTexto(''); setElegido(null); setTipo(TODOS); setAccion(TODOS); setUsuario(TODOS); setPeriodo(TODOS); setMostrar(POR_PAGINA); if (productoId) onQuitarProducto() }
    const filtro = <T,>(set: (v: T) => void) => (v: T) => { set(v); setMostrar(POR_PAGINA) }

    // Filtros de los desplegables; después, la opción elegida o el texto escrito en cualquier parte de la entrada
    const desde = inicioPeriodo(periodo)
    const visibles = (entradas ?? []).filter(e => {
        if (!delFiltroProducto(e)) return false
        if (tipo !== TODOS && e.tipo !== tipo) return false
        if (accion !== TODOS && e.accion !== accion) return false
        if (usuario !== TODOS && (e.usuario || 'Sistema') !== usuario) return false
        if (desde && diaLocal(new Date(e.created_at)) < desde) return false
        if (opcionElegida) {
            const [a, b] = opcionElegida.id.split('|')
            return e.tipo === a && e.registro_id === b
        }
        if (!q) return true
        return [e.tipo, e.referencia, NOMBRE_ACCION[e.accion], e.usuario, fecha(e.created_at), ...e.cambios.flatMap(c => [etiqueta(c.campo), valor(c.antes), valor(c.despues)])]
            .join(' ').toLowerCase().includes(q)
    })

    const pagina = visibles.slice(0, mostrar)

    const colorAccion = { Creado: 'bg-[#ecfdf3] text-[#067647]', Modificado: 'bg-[#eff4ff] text-[#1d4ed8]', Eliminado: 'bg-[#fde9e8] text-[#b42318]' }

    return (
        <section className="overflow-hidden rounded-md border border-[#e4e4e7] bg-white">
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#e4e4e7] px-5 py-3">
                <h2 className="text-[13px] font-semibold">Historial de cambios <span className="font-normal text-[#71717a]">· lotes y no conformidades</span></h2>
                <span className="text-xs text-[#71717a] tabular-nums">{visibles.length} {visibles.length === 1 ? 'cambio' : 'cambios'}</span>
            </div>
            <div className="flex flex-wrap items-end gap-3 border-b border-[#e4e4e7] bg-[#fafafa] px-5 py-3">
                <AutocompleteCombobox label="Buscar" placeholder="Lote, NC, usuario, campo…" className="w-full sm:min-w-44 sm:flex-1" allowsCustomValue
                    menuTrigger="focus" filterMode="external" emptyState="Ningún lote ni no conformidad coincide."
                    items={opcionesVisibles} getItemKey={o => o.id} getItemLabel={o => o.label}
                    renderItem={o => <span className="flex items-center justify-between gap-3"><span>{o.label}</span>{o.detalle && <span className="text-xs text-[#71717a]">{o.detalle}</span>}</span>}
                    inputValue={texto}
                    onInputChange={v => { setTexto(v); setMostrar(POR_PAGINA); if (opcionElegida && v !== opcionElegida.label) setElegido(null) }}
                    value={elegido} onChange={k => { setElegido(k === null ? null : String(k)); setTexto(k === null ? '' : opciones.find(o => o.id === k)?.label ?? ''); setMostrar(POR_PAGINA) }} />
                <SelectField label="Tipo" className="w-[calc(50%-0.375rem)] sm:w-36" items={OPCIONES_TIPO} getItemKey={o => o.id} getItemLabel={o => o.label}
                    value={tipo} onChange={k => { filtro(setTipo)(k === null ? TODOS : String(k)); setElegido(null); setTexto('') }} />
                <SelectField label="Acción" className="w-[calc(50%-0.375rem)] sm:w-32" items={OPCIONES_ACCION} getItemKey={o => o.id} getItemLabel={o => o.label}
                    value={accion} onChange={k => filtro(setAccion)(k === null ? TODOS : String(k))} />
                <SelectField label="Usuario" className="w-full sm:w-40" items={[{ id: TODOS, label: 'Todos' }, ...usuarios.map(u => ({ id: u, label: u }))]} getItemKey={o => o.id} getItemLabel={o => o.label}
                    value={usuario} onChange={k => filtro(setUsuario)(k === null ? TODOS : String(k))} />
                <SelectField label="Periodo" className="w-full sm:w-40" items={OPCIONES_PERIODO} getItemKey={o => o.id} getItemLabel={o => o.label}
                    value={periodo} onChange={k => filtro(setPeriodo)(k === null ? TODOS : String(k))} />
                {hayFiltros && (
                    <button type="button" onClick={limpiar} className="h-9 cursor-pointer rounded-md px-2 text-[13px] font-medium text-[#71717a] transition hover:bg-[#f4f4f5] hover:text-[#111111]">
                        Limpiar filtros
                    </button>
                )}
            </div>
            {producto && (
                <div className="flex flex-wrap items-center gap-2 border-b border-[#e4e4e7] px-5 py-2.5 text-[13px]">
                    <span className="text-[#71717a]">Producto:</span>
                    <span className="inline-flex items-center gap-1 rounded-full bg-[#111111] py-0.5 pr-1 pl-2.5 text-xs font-medium text-white">
                        {producto.nombre}
                        <button type="button" aria-label={`Quitar filtro del producto ${producto.nombre}`} onClick={onQuitarProducto}
                            className="flex size-4 cursor-pointer items-center justify-center rounded-full hover:bg-white/20">
                            <svg className="size-3" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" aria-hidden="true"><path d="M18 6 6 18M6 6l12 12" /></svg>
                        </button>
                    </span>
                    <span className="text-xs text-[#71717a]">sus lotes y las no conformidades ligadas</span>
                    <Link to={`/control-calidad?tab=productos&producto=${producto.id}`} className="ml-auto text-xs font-medium text-[#52525b] hover:text-[#111111] hover:underline">Volver al producto</Link>
                </div>
            )}

            {error && <p className="border-b border-[#f4f4f5] bg-[#fde9e8] px-5 py-2.5 text-sm text-[#b42318]">{error}</p>}
            {(!entradas || (productoId && !idsProducto)) && <div className="space-y-2 p-5" aria-label="Cargando historial">{[0, 1, 2].map(i => <div key={i} className="h-14 animate-pulse rounded-md bg-[#f4f4f5]" />)}</div>}
            {entradas && (!productoId || idsProducto) && !visibles.length && <p className="px-5 py-10 text-center text-sm text-[#71717a]">{entradas.length ? 'Ningún cambio coincide con el filtro.' : 'Todavía no hay cambios registrados.'}</p>}

            {pagina.length > 0 && (!productoId || idsProducto) && (
                    <ol>
                        {pagina.map(e => (
                            <li key={e.id} className="flex gap-4 border-b border-[#f4f4f5] px-5 py-3.5 last:border-b-0">
                                <span className="w-20 shrink-0 pt-0.5 text-xs leading-snug text-[#71717a] tabular-nums">{fecha(e.created_at)}<br />{hora(e.created_at)}</span>
                                <div className="min-w-0 flex-1">
                                    <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-[13px]">
                                        <span className="rounded bg-[#f4f4f5] px-1.5 py-0.5 text-[11px] font-medium text-[#52525b]">{e.tipo === 'Lote' ? 'Lote' : 'No conformidad'}</span>
                                        {e.accion === 'Eliminado'
                                            ? <span className="font-semibold">{e.referencia ?? '—'}</span>
                                            : <Link to={enlace(e)} className="font-semibold hover:text-[#e1251b] hover:underline">{e.referencia ?? '—'}</Link>}
                                        <span className={'rounded px-1.5 py-0.5 text-[11px] font-medium ' + colorAccion[e.accion]}>{NOMBRE_ACCION[e.accion]}</span>
                                        <span className="text-[#71717a]">por {e.usuario || 'Sistema'}</span>
                                    </div>
                                    {e.cambios.length > 0 && (
                                        <ul className="mt-2 space-y-1 text-[13px]">
                                            {e.cambios.map(c => (
                                                <li key={c.campo} className="flex flex-wrap gap-x-1.5">
                                                    <span className="text-[#52525b]">{etiqueta(c.campo)}:</span>
                                                    {e.accion === 'Creado' && (c.antes === null || c.antes === undefined)
                                                        ? <span className="break-words font-medium">{valor(c.despues)}</span>
                                                        : <>
                                                            <span className="break-words text-[#71717a] line-through decoration-[#d4d4d8]">{valor(c.antes)}</span>
                                                            <span className="text-[#a1a1aa]" aria-label="pasa a">→</span>
                                                            <span className="break-words font-medium">{valor(c.despues)}</span>
                                                        </>}
                                                </li>
                                            ))}
                                        </ul>
                                    )}
                                </div>
                            </li>
                        ))}
                    </ol>
            )}

            {visibles.length > mostrar && (
                <div className="border-t border-[#f4f4f5] px-5 py-3 text-center">
                    <button type="button" className="cursor-pointer text-[13px] font-medium text-[#52525b] hover:text-[#111111]" onClick={() => setMostrar(m => m + POR_PAGINA)}>
                        Ver más ({visibles.length - mostrar} restantes)
                    </button>
                </div>
            )}
        </section>
    )
}
