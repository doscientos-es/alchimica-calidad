import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { AutocompleteCombobox } from '@doscientos/ui'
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
const dia = (iso: string) => {
    const d = new Date(iso)
    const clave = (x: Date) => x.toLocaleDateString('es-ES')
    const ayer = new Date(); ayer.setDate(ayer.getDate() - 1)
    if (clave(d) === clave(new Date())) return 'Hoy'
    if (clave(d) === clave(ayer)) return 'Ayer'
    return d.toLocaleDateString('es-ES', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' })
}
const enlace = (e: Entrada) => e.tipo === 'Lote' ? `/control-calidad?tab=lotes&lote=${e.registro_id}` : `/no-conformidad?id=${e.registro_id}`

const POR_PAGINA = 100

/** Historial de cambios de lotes y no conformidades, lo más reciente arriba. */
export function HistorialCalidad() {
    const [entradas, setEntradas] = useState<Entrada[] | null>(null)
    const [error, setError] = useState('')
    const [texto, setTexto] = useState('')
    const [elegido, setElegido] = useState<string | null>(null)
    const [mostrar, setMostrar] = useState(POR_PAGINA)

    useEffect(() => {
        supabase?.from('historial').select('*').order('created_at', { ascending: false }).order('id', { ascending: false }).limit(2000)
            .then(({ data, error }) => {
                if (error) { setError(mensajeError(error)); setEntradas([]); return }
                setEntradas((data ?? []) as Entrada[])
            })
    }, [])

    // Opciones del filtro: todos los lotes, todas las NC y cada lote o NC con historial
    const registros = new Map<string, Opcion>()
    for (const e of entradas ?? []) {
        const id = `${e.tipo}|${e.registro_id}`
        if (!registros.has(id)) registros.set(id, { id, label: `${e.tipo === 'Lote' ? 'Lote' : 'NC'} ${e.referencia ?? '—'}`, detalle: e.accion === 'Eliminado' ? 'Eliminado' : undefined })
    }
    const opciones: Opcion[] = [
        { id: 'tipo|Lote', label: 'Todos los lotes' },
        { id: 'tipo|No conformidad', label: 'Todas las no conformidades' },
        ...[...registros.values()].sort((a, b) => a.label.localeCompare(b.label, 'es', { numeric: true })),
    ]
    const q = texto.trim().toLowerCase()
    const opcionElegida = opciones.find(o => o.id === elegido)
    const opcionesVisibles = !q || opcionElegida?.label.toLowerCase() === q ? opciones : opciones.filter(o => o.label.toLowerCase().includes(q))

    // Con una opción elegida se filtra por ella; si no, por el texto escrito en cualquier parte de la entrada
    const visibles = (entradas ?? []).filter(e => {
        if (opcionElegida) {
            const [a, b] = opcionElegida.id.split('|')
            return a === 'tipo' ? e.tipo === b : e.tipo === a && e.registro_id === b
        }
        if (!q) return true
        return [e.tipo, e.referencia, e.accion, e.usuario, ...e.cambios.flatMap(c => [etiqueta(c.campo), valor(c.antes), valor(c.despues)])]
            .join(' ').toLowerCase().includes(q)
    })

    const pagina = visibles.slice(0, mostrar)
    const grupos: { dia: string; entradas: Entrada[] }[] = []
    for (const e of pagina) {
        const d = dia(e.created_at)
        if (grupos.at(-1)?.dia !== d) grupos.push({ dia: d, entradas: [] })
        grupos.at(-1)!.entradas.push(e)
    }

    const colorAccion = { Creado: 'bg-[#ecfdf3] text-[#067647]', Modificado: 'bg-[#eff4ff] text-[#1d4ed8]', Eliminado: 'bg-[#fde9e8] text-[#b42318]' }

    return (
        <section className="overflow-hidden rounded-md border border-[#e4e4e7] bg-white">
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#e4e4e7] px-5 py-3">
                <h2 className="text-[13px] font-semibold">Historial de cambios <span className="font-normal text-[#71717a]">· lotes y no conformidades</span></h2>
                <AutocompleteCombobox aria-label="Filtrar historial" placeholder="Buscar lote, NC, usuario…" className="w-full sm:w-80" allowsCustomValue
                    menuTrigger="focus" filterMode="external" emptyState="Ningún lote ni no conformidad coincide."
                    items={opcionesVisibles} getItemKey={o => o.id} getItemLabel={o => o.label}
                    renderItem={o => <span className="flex items-center justify-between gap-3"><span>{o.label}</span>{o.detalle && <span className="text-xs text-[#71717a]">{o.detalle}</span>}</span>}
                    inputValue={texto}
                    onInputChange={v => { setTexto(v); setMostrar(POR_PAGINA); if (opcionElegida && v !== opcionElegida.label) setElegido(null) }}
                    value={elegido} onChange={k => { setElegido(k === null ? null : String(k)); setTexto(k === null ? '' : opciones.find(o => o.id === k)?.label ?? ''); setMostrar(POR_PAGINA) }} />
            </div>

            {error && <p className="border-b border-[#f4f4f5] bg-[#fde9e8] px-5 py-2.5 text-sm text-[#b42318]">{error}</p>}
            {!entradas && <div className="space-y-2 p-5" aria-label="Cargando historial">{[0, 1, 2].map(i => <div key={i} className="h-14 animate-pulse rounded-md bg-[#f4f4f5]" />)}</div>}
            {entradas && !visibles.length && <p className="px-5 py-10 text-center text-sm text-[#71717a]">{entradas.length ? 'Ningún cambio coincide con el filtro.' : 'Todavía no hay cambios registrados.'}</p>}

            {grupos.map(g => (
                <div key={g.dia}>
                    <p className="border-b border-[#f4f4f5] bg-[#fafafa] px-5 py-2 text-xs font-semibold tracking-wide text-[#71717a] uppercase first-letter:uppercase">{g.dia}</p>
                    <ol>
                        {g.entradas.map(e => (
                            <li key={e.id} className="flex gap-4 border-b border-[#f4f4f5] px-5 py-3.5 last:border-b-0">
                                <span className="w-11 shrink-0 pt-0.5 text-xs text-[#71717a] tabular-nums">{hora(e.created_at)}</span>
                                <div className="min-w-0 flex-1">
                                    <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-[13px]">
                                        <span className="rounded bg-[#f4f4f5] px-1.5 py-0.5 text-[11px] font-medium text-[#52525b]">{e.tipo === 'Lote' ? 'Lote' : 'No conformidad'}</span>
                                        {e.accion === 'Eliminado'
                                            ? <span className="font-semibold">{e.referencia ?? '—'}</span>
                                            : <Link to={enlace(e)} className="font-semibold hover:text-[#e1251b] hover:underline">{e.referencia ?? '—'}</Link>}
                                        <span className={'rounded px-1.5 py-0.5 text-[11px] font-medium ' + colorAccion[e.accion]}>{e.accion}</span>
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
                </div>
            ))}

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
